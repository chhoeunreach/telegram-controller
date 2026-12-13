<?php
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\{DB,Redis};
use App\Models\{CrmConversation,CrmMessage};
Artisan::command('crm:create-user {email} {--name=Local Admin}', function () {
 $email = $this->argument('email');
 validator(['email' => $email], ['email' => 'required|email|unique:users,email'])->validate();
 $password = \Illuminate\Support\Str::password(20);
 \App\Models\User::create(['name' => $this->option('name'), 'email' => $email, 'password' => \Illuminate\Support\Facades\Hash::make($password)]);
 $this->info('Email: '.$email);
 $this->info('Password: '.$password);
})->purpose('Create a CRM user with a generated password');

Artisan::command('crm:set-password {email} {password}', function () {
 $email = $this->argument('email');
 $password = $this->argument('password');
 $user = \App\Models\User::where('email', $email)->firstOrFail();
 $user->update(['password' => \Illuminate\Support\Facades\Hash::make($password)]);
 $this->info('Password updated successfully for: '.$email);
})->purpose('Set or reset password for an existing CRM user');
Artisan::command('crm:consume-events',function(){
 $redis=Redis::connection();$stream='crm:telegram:events';
 try {$redis->command('XGROUP',['CREATE',$stream,'laravel','0','MKSTREAM']);}catch(\Throwable $e){if(!str_contains($e->getMessage(),'BUSYGROUP'))throw $e;}
 $this->info('Consuming Telegram events');
 while(true){
  $batch=$redis->command('XREADGROUP',['GROUP','laravel',gethostname().'-'.getmypid(),'COUNT',25,'BLOCK',2000,'STREAMS',$stream,'>']);
  if(!$batch)continue;
  foreach($batch as $streamName=>$entries){foreach($entries as $entryId=>$fields){
   try{
    $event=json_decode($fields['payload'],true,512,JSON_THROW_ON_ERROR);
    DB::transaction(function()use($event){
     $account=(int)$event['account_id'];$type=$event['event_type'];
     if($type==='account.heartbeat'){DB::table('telegram_accounts')->where('id',$account)->update(['status'=>'online','last_seen_at'=>now()]);return;}
     $peer=$event['peer_id']??null;$msgId=$event['message_id']??null;
     if(!$peer || !$msgId){DB::table('crm_message_events')->insert(['telegram_account_id'=>$account,'event_type'=>$type,'payload'=>json_encode($event),'created_at'=>now(),'updated_at'=>now()]);return;}
     $conversation=CrmConversation::firstOrCreate(['telegram_account_id'=>$account,'peer_id'=>(string)$peer],['title'=>(string)($event['title']??$peer)]);
     $message=CrmMessage::firstOrCreate(['crm_conversation_id'=>$conversation->id,'telegram_message_id'=>(string)$msgId],['body'=>$event['text']??null,'outgoing'=>(bool)($event['outgoing']??false),'telegram_date'=>$event['date']??null]);
     if($type==='message.edited')$message->update(['body'=>$event['text']??null,'edited_at'=>now()]);
     if($type==='message.deleted')$message->update(['is_deleted'=>true]);
     DB::table('crm_message_events')->insert(['crm_message_id'=>$message->id,'telegram_account_id'=>$account,'event_type'=>$type,'payload'=>json_encode($event),'created_at'=>now(),'updated_at'=>now()]);
     $conversation->update(['last_message_at'=>now()]);
    });
    $redis->command('XACK',[$stream,'laravel',$entryId]);
   }catch(\Throwable $e){report($e);usleep(500000);}
  }}
 }
})->purpose('Persist Telegram MTProto events to CRM');
