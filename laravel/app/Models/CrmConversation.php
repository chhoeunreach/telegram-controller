<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class CrmConversation extends Model {
 protected $fillable=['telegram_account_id','peer_id','title','photo_path','last_message_at','assigned_user_id','peer_type','read_only','history_complete','is_owner','is_member'];
 protected $casts=['read_only'=>'boolean','history_complete'=>'boolean','is_owner'=>'boolean','is_member'=>'boolean'];
 public function account(){return $this->belongsTo(TelegramAccount::class,'telegram_account_id');}
 public function messages(){return $this->hasMany(CrmMessage::class);}
}
