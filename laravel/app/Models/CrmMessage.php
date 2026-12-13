<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class CrmMessage extends Model {
 protected $fillable=['crm_conversation_id','telegram_message_id','outgoing','body','is_deleted','telegram_date','edited_at','sender_name','media_path','media_name','media_mime','media_size','media_state'];
 protected $hidden=['media_path'];
 protected $casts=['outgoing'=>'boolean','is_deleted'=>'boolean','telegram_date'=>'datetime','edited_at'=>'datetime'];
}
