<?php

namespace App\Http\Controllers;

use App\Models\{CrmConversation, CrmMessage, TelegramAccount};
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class TelegramWorkerController extends Controller
{
    public function event(Request $request, int $account)
    {
        $owner = TelegramAccount::findOrFail($account);
        $data = $request->validate([
            'type' => 'required|in:heartbeat,contacts,dialog,message,deleted,history,profile',
            'telegram_name'=>'nullable|string|max:255','telegram_username'=>'nullable|string|max:255',
            'telegram_user_id'=>'nullable|string|max:64','profile_photo_path'=>['nullable','string','regex:/^account_'.$account.'\/profile\.jpg$/'],
            'peer_id' => ['nullable', 'string', 'regex:/^-?[0-9]{1,20}$/'],
            'photo_path' => ['nullable', 'string', 'max:255'],
            'title' => 'nullable|string|max:255', 'peer_type' => 'nullable|in:private,group,channel',
            'read_only' => 'nullable|boolean', 'history_complete' => 'nullable|boolean',
            'is_owner' => 'nullable|boolean', 'is_member' => 'nullable|boolean',
            'message_id' => 'nullable|integer|min:1', 'body' => 'nullable|string|max:100000',
            'outgoing' => 'nullable|boolean', 'date' => 'nullable|date', 'edited_at' => 'nullable|date',
            'sender_name' => 'nullable|string|max:255',
            'media_path' => ['nullable', 'string', 'regex:/^account_'.$account.'\/[a-f0-9]{32}\.bin$/'],
            'media_name' => 'nullable|string|max:255', 'media_mime' => 'nullable|string|max:255',
            'media_size' => 'nullable|integer|min:0', 'media_state' => 'nullable|in:available,too_large,unavailable',
            'message_ids' => 'nullable|array|max:1000', 'message_ids.*' => 'integer|min:1',
            'contacts' => 'nullable|array|max:200', 'contacts.*.peer_id' => ['required', 'string', 'regex:/^[0-9]{1,20}$/'],
            'contacts.*.name' => 'required|string|max:255', 'contacts.*.username' => 'nullable|string|max:255',
            'contacts.*.phone' => 'nullable|string|max:32',
        ]);
        DB::transaction(function () use ($owner, $account, $data) {
            if ($data['type'] === 'profile') {
                $owner->updateTelegramProfile($data);
                return;
            }
            if ($data['type'] === 'heartbeat') {
                $owner->update(['status' => 'online', 'last_seen_at' => now()]);
                return;
            }
            if ($data['type'] === 'contacts') {
                foreach ($data['contacts'] ?? [] as $contact) {
                    DB::table('telegram_contacts')->updateOrInsert(['telegram_account_id' => $account, 'peer_id' => $contact['peer_id']], [
                        'name' => $contact['name'], 'username' => $contact['username'] ?? null, 'phone' => $contact['phone'] ?? null,
                        'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
                return;
            }
            // Telegram deletions without a peer are ambiguous across channels.
            if (empty($data['peer_id'])) return;
            $conversation = CrmConversation::firstOrCreate(['telegram_account_id' => $account, 'peer_id' => $data['peer_id']], ['title' => $data['title'] ?? $data['peer_id']]);
            if ($data['type'] === 'dialog') {
                $conversation->update(array_intersect_key($data, array_flip(['title', 'photo_path', 'peer_type', 'read_only', 'is_owner', 'is_member'])));
                return;
            }
            if ($data['type'] === 'history') {
                $conversation->update(['history_complete' => $data['history_complete'] ?? false]);
                return;
            }
            if ($data['type'] === 'deleted') {
                $conversation->messages()->whereIn('telegram_message_id', $data['message_ids'] ?? [])->update(['is_deleted' => true]);
                return;
            }
            abort_unless(!empty($data['message_id']), 422, 'Message ID is required.');
            $message = CrmMessage::firstOrNew(['crm_conversation_id' => $conversation->id, 'telegram_message_id' => (string) $data['message_id']]);
            // Reimporting history must never erase a newer edit or deletion marker.
            $edited = isset($data['edited_at']) ? Carbon::parse($data['edited_at']) : null;
            $stale = $message->exists && $message->edited_at && (!$edited || $edited->lt($message->edited_at));
            if (!$stale) {
                $message->fill(array_intersect_key($data, array_flip(['body', 'outgoing', 'sender_name', 'media_path', 'media_name', 'media_mime', 'media_size', 'media_state'])));
                $message->telegram_date = isset($data['date']) ? Carbon::parse($data['date'])->utc() : $message->telegram_date;
                $message->edited_at = $edited;
                $message->save();
            }
            if ($message->telegram_date && (!$conversation->last_message_at || $message->telegram_date->gt(Carbon::parse($conversation->last_message_at)))) {
                $conversation->update(['last_message_at' => $message->telegram_date]);
            }
        });
        return response()->json(['ok' => true]);
    }

    public function claim(int $account)
    {
        TelegramAccount::findOrFail($account);
        $command = DB::transaction(function () use ($account) {
            $row = DB::table('crm_outbound_commands')->join('crm_conversations', 'crm_conversations.id', '=', 'crm_outbound_commands.crm_conversation_id')
                ->where('crm_conversations.telegram_account_id', $account)->where('crm_outbound_commands.status', 'queued')
                ->select('crm_outbound_commands.*', 'crm_conversations.peer_id')->orderBy('crm_outbound_commands.id')->lockForUpdate()->first();
            if (!$row) return null;
            $claimed = DB::table('crm_outbound_commands')->where('id', $row->id)->where('status', 'queued')->update(['status' => 'processing', 'updated_at' => now()]);
            if (!$claimed) return null;
            $row->payload = json_decode($row->payload ?? '{}', true);
            return $row;
        });
        return response()->json(['command' => $command]);
    }

    public function complete(Request $request, int $account, int $command)
    {
        $data = $request->validate(['status' => 'required|in:sent,failed,unknown', 'telegram_message_id' => 'nullable|string|max:64', 'error' => 'nullable|string|max:500']);
        $row = DB::table('crm_outbound_commands')->where('id', $command)
            ->whereIn('crm_conversation_id', CrmConversation::where('telegram_account_id', $account)->select('id'))->first();
        abort_unless($row, 404);
        // A repeated completion acknowledgement is harmless; claimed commands never auto-retry.
        DB::table('crm_outbound_commands')->where('id', $command)->where('status', 'processing')->update([...$data, 'updated_at' => now()]);
        return response()->json(['ok' => true]);
    }
}
