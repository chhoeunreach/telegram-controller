<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class TelegramAccount extends Model {
 protected $fillable=['label','phone_e164','status','last_seen_at','telegram_name','telegram_username','telegram_user_id','profile_photo_path','profile_updated_at'];
 protected $hidden=['profile_photo_path'];
 protected $casts=['profile_updated_at'=>'datetime'];
 public function updateTelegramProfile(array $profile): void {
  $data=validator($profile,[
   'telegram_name'=>'nullable|string|max:255','telegram_username'=>'nullable|string|max:255',
   'telegram_user_id'=>'nullable|string|max:64',
   'profile_photo_path'=>['nullable','string','regex:/^account_'.$this->id.'\/profile\.jpg$/'],
  ])->validate();
  if(($this->label==='Telegram account'||!$this->label)&&!empty($data['telegram_name']))$data['label']=$data['telegram_name'];
  $this->update([...$data,'profile_updated_at'=>now()]);
 }
 public function users(){return $this->belongsToMany(User::class,'telegram_account_user');}
 public function conversations(){return $this->hasMany(CrmConversation::class);}
}
