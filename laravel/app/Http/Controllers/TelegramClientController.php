<?php

namespace App\Http\Controllers;

use App\Models\{CrmConversation, CrmMessage, TelegramAccount};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TelegramClientController extends Controller
{
    private function isSuperAdmin(Request $request): bool
    {
        return $request->user()?->isSuperAdmin() ?? true;
    }

    private function account(Request $request, int $id): TelegramAccount
    {
        if ($this->isSuperAdmin($request)) {
            return TelegramAccount::findOrFail($id);
        }
        return TelegramAccount::whereHas('users', fn ($q) => $q->where('users.id', $request->user()->id))->findOrFail($id);
    }

    public function contacts(Request $request)
    {
        $query = DB::table('telegram_contacts');
        if (! $this->isSuperAdmin($request)) {
            $ids = TelegramAccount::whereHas('users', fn ($q) => $q->where('users.id', $request->user()->id))->select('id');
            $query->whereIn('telegram_account_id', $ids);
        }
        $data = $request->validate(['account_id' => 'nullable|integer', 'q' => 'nullable|string|max:100', 'page' => 'nullable|integer|min:1']);
        if (!empty($data['account_id'])) $query->where('telegram_account_id', $data['account_id']);
        if (!empty($data['q'])) $query->where(function ($q) use ($data) { $q->where('name', 'like', '%'.$data['q'].'%')->orWhere('username', 'like', '%'.$data['q'].'%'); });
        return response()->json($query->orderBy('name')->paginate(100));
    }

    public function openContact(Request $request, int $contact)
    {
        $row = DB::table('telegram_contacts')->where('id', $contact)->first();
        abort_unless($row, 404);
        $this->account($request, $row->telegram_account_id);
        $conversation = CrmConversation::firstOrCreate(['telegram_account_id' => $row->telegram_account_id, 'peer_id' => $row->peer_id], ['title' => $row->name, 'peer_type' => 'private']);
        return response()->json(['conversation' => $conversation]);
    }

    public function history(Request $request, CrmConversation $conversation)
    {
        $this->account($request, $conversation->telegram_account_id);
        $existing = DB::table('crm_outbound_commands')->where('crm_conversation_id', $conversation->id)->where('kind', 'history')->whereIn('status', ['queued', 'processing'])->first();
        if ($existing) return response()->json(['command_id' => $existing->id, 'queued' => true], 202);
        $ids = $conversation->messages()->pluck('telegram_message_id')->map(fn ($id) => (int) $id);
        $id = DB::table('crm_outbound_commands')->insertGetId([
            'idempotency_key' => Str::uuid()->toString(), 'crm_conversation_id' => $conversation->id,
            'user_id' => $request->user()->id, 'body' => '', 'kind' => 'history',
            'payload' => json_encode(['before' => $ids->min() ?? 0]), 'status' => 'queued', 'created_at' => now(), 'updated_at' => now(),
        ]);
        return response()->json(['command_id' => $id, 'queued' => true], 202);
    }

    public function sendMedia(Request $request, CrmConversation $conversation)
    {
        $this->account($request, $conversation->telegram_account_id);
        if (! $this->isSuperAdmin($request)) {
            abort_if($conversation->read_only, 403, 'This channel is read-only.');
        }
        $data = $request->validate(['file' => 'required|file|max:51200', 'body' => 'nullable|string|max:1024', 'client_id' => 'required|uuid']);
        $existing = DB::table('crm_outbound_commands')->where('idempotency_key', $data['client_id'])->first();
        if ($existing) {
            abort_unless($existing->user_id === $request->user()->id && $existing->crm_conversation_id === $conversation->id, 409);
            return response()->json(['queued' => true, 'command_id' => $data['client_id']], 202);
        }
        $directory = rtrim(config('telegram.media_dir'), '/').'/account_'.$conversation->telegram_account_id;
        $file = $request->file('file');
        $filename = bin2hex(random_bytes(16)).'.bin';
        $name = mb_substr(basename($file->getClientOriginalName()), 0, 255);
        $mime = $file->getMimeType();
        $file->move($directory, $filename);
        try {
            DB::table('crm_outbound_commands')->insert([
                'idempotency_key' => $data['client_id'], 'crm_conversation_id' => $conversation->id, 'user_id' => $request->user()->id,
                'body' => $data['body'] ?? '', 'kind' => 'send_media', 'status' => 'queued',
                'payload' => json_encode(['media_path' => 'account_'.$conversation->telegram_account_id.'/'.$filename, 'media_name' => $name, 'media_mime' => $mime]),
                'created_at' => now(), 'updated_at' => now(),
            ]);
        } catch (\Throwable $e) {
            if (is_file($directory.'/'.$filename)) {
                unlink($directory.'/'.$filename);
            }
            throw $e;
        }
        return response()->json(['queued' => true, 'command_id' => $data['client_id']], 202);
    }

    public function media(Request $request, CrmMessage $message)
    {
        $conversation = CrmConversation::findOrFail($message->crm_conversation_id);
        $this->account($request, $conversation->telegram_account_id);
        $relative = $message->media_path ?? '';
        abort_unless(preg_match('/^account_'.$conversation->telegram_account_id.'\/[a-f0-9]{32}\.bin$/', $relative), 404);
        $root = realpath(config('telegram.media_dir'));
        $path = realpath(config('telegram.media_dir').'/'.$relative);
        abort_unless($root && $path && str_starts_with($path, $root.DIRECTORY_SEPARATOR) && is_file($path), 404);
        $mime = mime_content_type($path) ?: 'application/octet-stream';
        $inline = !$request->boolean('download') && in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4']);
        return response()->download($path, $message->media_name ?: 'attachment', [
            'Content-Type' => $mime, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
        ], $inline ? 'inline' : 'attachment');
    }
}
