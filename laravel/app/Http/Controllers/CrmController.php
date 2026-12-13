<?php
namespace App\Http\Controllers;
use App\Models\{CrmConversation,TelegramAccount};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB,Redis,Log};
use Illuminate\Support\Str;

class CrmController extends Controller {
 private function isSuperAdmin(Request $r): bool {
  return $r->user()?->isSuperAdmin() ?? true;
 }

 private function permitted(Request $r){
  if ($this->isSuperAdmin($r)) {
   return TelegramAccount::query();
  }
  return TelegramAccount::whereHas('users',fn($q)=>$q->where('users.id',$r->user()->id));
 }

 public function index(Request $r){
  $ids=$this->permitted($r)->pluck('id');
  $accounts=TelegramAccount::whereIn('id',$ids)->orderBy('label')->get();
  $conversations=CrmConversation::whereIn('telegram_account_id',$ids)->with('account')->orderByDesc('last_message_at')->paginate(30);
  return view('crm',compact('accounts','conversations'));
 }

 public function show(Request $r,CrmConversation $conversation){
  if (!$this->isSuperAdmin($r)) {
   abort_unless($this->permitted($r)->whereKey($conversation->telegram_account_id)->exists(),403);
  }
  $data=$r->validate(['before'=>'nullable|integer|min:1']);
  $cast=DB::getDriverName()==='sqlite'?'INTEGER':'SIGNED';
  $query=$conversation->messages();
  if(!empty($data['before']))$query->whereRaw('CAST(telegram_message_id AS '.$cast.') < ?',[$data['before']]);
  $messages=$query->orderByRaw('CAST(telegram_message_id AS '.$cast.') DESC')->limit(51)->get();
  $more=$messages->count()>50;
  $commands=DB::table('crm_outbound_commands')->where('crm_conversation_id',$conversation->id)->orderByDesc('id')->limit(30)->get(['id','body','kind','status','telegram_message_id','error','created_at']);
  return response()->json([
   'conversation'=>$conversation,
   'messages'=>$messages->take(50)->reverse()->values(),
   'has_more'=>$more,
   'commands'=>$commands,
   'is_super_admin'=>$this->isSuperAdmin($r),
  ]);
 }

 public function reply(Request $r,CrmConversation $conversation){
  if (!$this->isSuperAdmin($r)) {
   abort_unless($this->permitted($r)->whereKey($conversation->telegram_account_id)->exists(),403);
   abort_if($conversation->read_only,403,'This channel is read-only.');
  }
  $data=$r->validate(['body'=>['required','string','max:4096'],'client_id'=>'nullable|uuid']);
  $id=$data['client_id']??Str::uuid()->toString();
  $existing=DB::table('crm_outbound_commands')->where('idempotency_key',$id)->first();
  if($existing){
   abort_unless($existing->user_id===$r->user()->id&&$existing->crm_conversation_id===$conversation->id,409);
   return response()->json(['queued'=>true,'command_id'=>$id],202);
  }
  DB::transaction(function()use($r,$conversation,$data,$id){
   DB::table('crm_outbound_commands')->insert(['idempotency_key'=>$id,'crm_conversation_id'=>$conversation->id,'user_id'=>$r->user()->id,'body'=>$data['body'],'status'=>'queued','created_at'=>now(),'updated_at'=>now()]);
  });
  // The sender polls DB-backed queued commands via a Redis wakeup hint; a missing hint is recoverable.
  try {
   if(config('telegram.redis_wakeup'))Redis::connection()->publish('crm:outbound:wakeup',(string)$conversation->telegram_account_id);
  } catch (\Throwable $e) {
   Log::warning('Redis reply wakeup unavailable; the worker will poll the durable command queue.');
  }
  return response()->json(['queued'=>true,'command_id'=>$id,'bypassed_readonly'=>$conversation->read_only],202);
 }
}
