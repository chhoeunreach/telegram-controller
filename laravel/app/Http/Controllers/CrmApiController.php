<?php
namespace App\Http\Controllers;
use App\Models\{CrmConversation,TelegramAccount};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CrmApiController extends Controller {
 private function isSuperAdmin(Request $request): bool {
  return $request->user()?->isSuperAdmin() ?? true;
 }

 private function permittedAccounts(Request $request) {
  if ($this->isSuperAdmin($request)) {
   return TelegramAccount::query();
  }
  return TelegramAccount::whereHas('users', fn($q) => $q->where('users.id', $request->user()->id));
 }

 public function accounts(Request $request){
  $query = $this->permittedAccounts($request);
  $data = $query
   ->orderByRaw("CASE WHEN status = 'online' THEN 1 WHEN status = 'authorized' THEN 2 ELSE 3 END")
   ->orderByDesc('id')
   ->get(['id','label','phone_e164','status','last_seen_at','telegram_name','telegram_username','telegram_user_id','profile_photo_path','profile_updated_at']);
  foreach($data as $account){
   if($account->status==='online'&&(!$account->last_seen_at||\Illuminate\Support\Carbon::parse($account->last_seen_at)->lt(now()->subSeconds(90))))$account->status='authorized';
   $account->setAttribute('profile_photo_url',$account->profile_photo_path?'/crm/api/accounts/'.$account->id.'/photo?v='.($account->profile_updated_at?->timestamp??0):null);
  }
  return response()->json([
   'data' => $data,
   'is_super_admin' => $this->isSuperAdmin($request),
   'bypass_active' => true,
  ]);
 }

 public function conversations(Request $request){
  $accountIds = $this->permittedAccounts($request)->pluck('id');

  $chatsQuery = DB::table('crm_conversations as c');
  if (!$this->isSuperAdmin($request)) {
   $chatsQuery->whereIn('c.telegram_account_id', $accountIds);
  }

  $chats = $chatsQuery
   ->leftJoin('crm_messages as m', 'm.id', '=', DB::raw('(SELECT MAX(id) FROM crm_messages WHERE crm_conversation_id = c.id)'))
   ->select([
    'c.id',
    'c.title',
    'c.peer_id',
    'c.peer_type',
    'c.photo_path',
    'c.read_only',
    'c.history_complete',
    'c.is_owner',
    'c.is_member',
    'c.telegram_account_id',
    'c.last_message_at',
    'c.assigned_user_id',
    'm.body as last_message',
    'm.sender_name as last_sender_name',
    'm.outgoing as last_message_outgoing',
    'm.telegram_date as last_message_date',
    'm.media_name as last_media_name',
    DB::raw('(SELECT COUNT(*) FROM crm_messages WHERE crm_conversation_id = c.id AND outgoing = 0) as unread_count'),
   ])
   ->orderByDesc('c.last_message_at')
   ->limit(500)
   ->get();

  foreach($chats as $chat){
   $chat->photo_url = $chat->photo_path ? '/crm/api/conversations/'.$chat->id.'/photo' : null;
   if (empty($chat->last_message) && !empty($chat->last_media_name)) {
    $chat->last_message = $chat->last_media_name === 'Photo' ? '📷 Photo' : '['.$chat->last_media_name.']';
   }
  }

  $contactsQuery = DB::table('telegram_contacts');
  if (!$this->isSuperAdmin($request)) {
   $contactsQuery->whereIn('telegram_account_id', $accountIds);
  }

  $contacts = $contactsQuery
   ->whereNotNull('name')
   ->where('name', '!=', '')
   ->orderBy('id')
   ->limit(60)
   ->get(['id', 'telegram_account_id', 'peer_id', 'name', 'username', 'phone']);

  return response()->json([
   'data' => $chats,
   'contacts' => $contacts,
   'is_super_admin' => $this->isSuperAdmin($request),
   'bypass_active' => true,
  ]);
 }

 public function conversationPhoto(Request $request, CrmConversation $conversation){
  if (!$this->isSuperAdmin($request)) {
   $allowed = TelegramAccount::whereHas('users', fn($q)=>$q->where('users.id', $request->user()->id))->whereKey($conversation->telegram_account_id)->exists();
   abort_unless($allowed, 403);
  }
  abort_unless($conversation->photo_path, 404);
  $root = realpath(config('telegram.media_dir'));
  $path = realpath(config('telegram.media_dir').'/'.$conversation->photo_path);
  abort_unless($root && $path && str_starts_with($path, $root.DIRECTORY_SEPARATOR) && is_file($path), 404);
  return response()->file($path, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, max-age=86400']);
 }

 public function dashboard(Request $request){
  $data=$request->validate(['account_id'=>'nullable|integer|min:1']);
  $accounts=$this->permittedAccounts($request);
  if(!empty($data['account_id']))$accounts->whereKey($data['account_id']);
  $ids=$accounts->pluck('id');
  $base=CrmConversation::whereIn('telegram_account_id',$ids)->where('is_member',true);
  $counts=[];
  foreach(['groups'=>'group','channels'=>'channel'] as $plural=>$type){
   $query=(clone $base)->where('peer_type',$type);
   $counts['all_'.$plural]=(clone $query)->count();
   $counts['owned_'.$plural]=(clone $query)->where('is_owner',true)->count();
   $counts['joined_'.$plural]=(clone $query)->where('is_owner',false)->count();
  }
  $counts['accounts']=$ids->count();
  $counts['contacts']=\Illuminate\Support\Facades\DB::table('telegram_contacts')->whereIn('telegram_account_id',$ids)->count();
  $counts['messages']=\App\Models\CrmMessage::whereIn('crm_conversation_id',CrmConversation::whereIn('telegram_account_id',$ids)->select('id'))->count();
  return response()->json(['counts'=>$counts, 'is_super_admin'=>$this->isSuperAdmin($request)])->header('Cache-Control','no-store');
 }
}
