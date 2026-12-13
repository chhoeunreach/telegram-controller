<?php

namespace App\Http\Controllers;

use App\Models\TelegramAccount;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{Cache, Crypt, DB, Http};

class TelegramLoginController extends Controller
{
    private function bridge(string $path, array $data = [], bool $get = false): array
    {
        abort_unless(config('telegram.login_token'), 503, 'The Telegram login service is not configured.');
        try {
            $client = Http::withToken(config('telegram.login_token'))->acceptJson()->timeout(35)->connectTimeout(3);
            $url = rtrim(config('telegram.login_url'), '/').$path;
            $response = $get ? $client->get($url) : $client->post($url, $data);
        } catch (ConnectionException $e) {
            abort(503, 'The Telegram login service is unavailable. Start telethon/login_service.py.');
        }
        if (! $response->successful()) {
            abort(in_array($response->status(), [400, 404, 409, 422, 429, 503]) ? $response->status() : 502,
                $response->json('message') ?? 'The Telegram login service is unavailable.');
        }
        return $response->json();
    }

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

    private function key(Request $request, TelegramAccount $account): string
    {
        return 'telegram-login:'.$request->user()->id.':'.$account->id;
    }

    private function canConfigure(Request $request): bool
    {
        if ($this->isSuperAdmin($request)) {
            return true;
        }
        return config('telegram.setup_user_id') && (string) $request->user()->id === (string) config('telegram.setup_user_id');
    }

    public function configuration(Request $request)
    {
        $result = $this->bridge('/health', get: true);
        return response()->json(['configured' => (bool) ($result['configured'] ?? false), 'can_configure' => $this->canConfigure($request)])->header('Cache-Control', 'no-store');
    }

    public function saveConfiguration(Request $request)
    {
        abort_unless($this->canConfigure($request), 403, 'Only the configured workspace administrator can change Telegram credentials.');
        $data = $request->validate([
            'api_id' => 'required|integer|min:1|max:2147483647',
            'api_hash' => ['required', 'string', 'regex:/^[a-fA-F0-9]{32}$/'],
        ]);
        $saved = Cache::lock('telegram-credentials-setup', 10)->get(function () use ($data) {
            $path = config('telegram.env_path');
            abort_unless(is_file($path) && is_writable($path) && is_writable(dirname($path)), 503, 'The server Telegram configuration file is not writable.');
            $contents = file_get_contents($path);
            foreach (['TELEGRAM_API_ID' => (string) $data['api_id'], 'TELEGRAM_API_HASH' => $data['api_hash']] as $key => $value) {
                $pattern = '/^'.preg_quote($key, '/').'=.*$/m';
                $contents = preg_match($pattern, $contents)
                    ? preg_replace($pattern, $key.'='.$value, $contents)
                    : rtrim($contents)."\n".$key.'='.$value."\n";
            }
            $temporary = tempnam(dirname($path), '.telegram-config-');
            abort_if($temporary === false, 503, 'Could not save Telegram configuration.');
            try {
                chmod($temporary, 0600);
                abort_if(file_put_contents($temporary, $contents, LOCK_EX) === false, 503, 'Could not save Telegram configuration.');
                abort_unless(rename($temporary, $path), 503, 'Could not save Telegram configuration.');
            } finally {
                if (is_file($temporary)) unlink($temporary);
            }
            return true;
        });
        abort_unless($saved, 409, 'Another configuration update is in progress. Try again.');
        return response()->json(['saved' => true])->header('Cache-Control', 'no-store');
    }

    public function start(Request $request)
    {
        $data = $request->validate([
            'method' => 'required|in:phone,qr',
            'label' => 'nullable|string|max:100',
            'phone' => ['nullable', 'required_if:method,phone', 'regex:/^\+[1-9][0-9]{6,14}$/'],
            'account_id' => 'nullable|integer|min:1',
        ]);
        $data['label'] = trim($data['label'] ?? '') ?: 'Telegram account';
        $health = $this->bridge('/health', get: true);
        abort_unless($health['configured'] ?? false, 503, 'Add your Telegram API ID and API hash to telethon/.env, then check setup again.');

        $result = Cache::lock('telegram-login-user:'.$request->user()->id, 45)->get(fn () => $this->startForUser($request, $data));
        abort_if($result === false, 409, 'A sign-in request is already in progress.');
        return response()->json($result)->header('Cache-Control', 'no-store');
    }

    private function startForUser(Request $request, array $data): array|false
    {
        if (! empty($data['account_id'])) {
            $account = $this->account($request, $data['account_id']);
        } elseif ($data['method'] === 'phone' && $existing = TelegramAccount::where('phone_e164', $data['phone'])->first()) {
            $account = $this->account($request, $existing->id);
        } elseif ($draft = TelegramAccount::whereHas('users', fn ($q) => $q->where('users.id', $request->user()->id))
            ->where('status', 'pending')->whereNull('phone_e164')->latest('id')->first()) {
            // Reuse a draft across page visits and retries. It is not a connected account.
            $account = $draft;
        } else {
            $account = DB::transaction(function () use ($request, $data) {
                $account = TelegramAccount::create(['label' => $data['label'], 'phone_e164' => $data['method'] === 'phone' ? $data['phone'] : null, 'status' => 'pending']);
                $account->users()->attach($request->user()->id);
                return $account;
            });
        }
        abort_if(in_array($account->status, ['online', 'authorized']), 409, 'This account is already signed in.');
        if ($data['method'] === 'phone') {
            abort_if($account->phone_e164 && $account->phone_e164 !== $data['phone'], 422, 'Use the phone number assigned to this account.');
        }

        $result = Cache::lock('telegram-login-start:'.$account->id, 45)->get(function () use ($request, $data, $account) {
            $key = $this->key($request, $account);
            if ($previous = Cache::get($key)) {
                try {
                    if (Cache::get($key.':method') === $data['method'] && Cache::get($key.':phone') === ($data['phone'] ?? null)) {
                        $active = $this->bridge('/flows/'.Crypt::decryptString($previous).'/status');
                        if (in_array($active['state'] ?? '', ['qr', 'code', 'password', 'authorized'])) {
                            return $this->present($account, $active);
                        }
                    }
                    $this->bridge('/flows/'.Crypt::decryptString($previous).'/cancel');
                } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
                    if ($e->getStatusCode() !== 404) throw $e;
                }
                Cache::forget($key);
            }
            $result = $this->bridge('/flows', ['account_id' => $account->id, 'method' => $data['method'], 'phone' => $data['method'] === 'phone' ? $data['phone'] : null]);
            Cache::put($key, Crypt::encryptString($result['flow_id']), 360);
            Cache::put($key.':method', $data['method'], 360);
            Cache::put($key.':phone', $data['phone'] ?? null, 360);
            return $this->present($account, $result);
        });
        return $result;
    }

    public function action(Request $request, int $account, string $action)
    {
        $account = $this->account($request, $account);
        $payload = match ($action) {
            'code' => $request->validate(['code' => 'required|string|regex:/^[0-9]{4,8}$/']),
            'password' => $request->validate(['password' => 'required|string|max:256']),
            default => [],
        };
        $key = $this->key($request, $account);
        $encrypted = Cache::get($key);
        if (! $encrypted && $action === 'cancel') {
            return response()->json(['account_id' => $account->id, 'state' => 'cancelled'])->header('Cache-Control', 'no-store');
        }
        abort_unless($encrypted, 410, 'Login expired. Start again.');
        try {
            $result = $this->bridge('/flows/'.Crypt::decryptString($encrypted).'/'.$action, $payload);
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            if ($action !== 'cancel' || $e->getStatusCode() !== 404) throw $e;
            $result = ['state' => 'cancelled'];
        }
        if ($action === 'cancel') Cache::forget($key);
        return response()->json($this->present($account, $result))->header('Cache-Control', 'no-store');
    }

    private function present(TelegramAccount $account, array $result): array
    {
        if (($result['state'] ?? null) === 'authorized') {
            $phone = $result['phone'] ?? '';
            abort_unless(preg_match('/^\+[1-9][0-9]{6,14}$/', $phone), 502, 'Telegram returned an invalid phone number.');
            abort_if(TelegramAccount::where('phone_e164', $phone)->where('id', '!=', $account->id)->exists(), 409, 'This Telegram phone number is already registered. Use its existing account.');
            $account->update(['phone_e164' => $phone, 'status' => 'authorized']);
            if (is_array($result['profile'] ?? null)) $account->updateTelegramProfile($result['profile']);
        }
        return ['account_id' => $account->id, ...array_intersect_key($result, array_flip(['state', 'expires_at', 'qr_image', 'qr_expires_at']))];
    }

    public function worker(Request $request, int $account, string $action)
    {
        $account = $this->account($request, $account);
        abort_unless(in_array($account->status, ['authorized', 'online']), 409, 'Sign in to this Telegram account first.');
        if ($action === 'start') {
            $current = $this->bridge('/workers/'.$account->id.'/status');
            if (in_array($current['state'] ?? '', ['running', 'starting'])) return response()->json($current)->header('Cache-Control', 'no-store');
        }
        if (in_array($action, ['start', 'stop'])) {
            DB::table('crm_outbound_commands')->whereIn('crm_conversation_id', \App\Models\CrmConversation::where('telegram_account_id', $account->id)->select('id'))
                ->where('status', 'processing')->update(['status' => 'unknown', 'error' => 'Worker stopped before completion was confirmed. Check Telegram before sending again.', 'updated_at' => now()]);
        }
        $result = $this->bridge('/workers/'.$account->id.'/'.$action);
        if ($action === 'stop') $account->update(['status' => 'authorized']);
        if (($result['state'] ?? '') === 'unauthorized') $account->update(['status' => 'pending', 'last_seen_at' => null]);
        return response()->json($result)->header('Cache-Control', 'no-store');
    }

    public function photo(Request $request, int $account)
    {
        $account = $this->account($request, $account);
        abort_unless($account->profile_photo_path === 'account_'.$account->id.'/profile.jpg', 404);
        $root = realpath(config('telegram.media_dir'));
        $path = realpath(config('telegram.media_dir').'/'.$account->profile_photo_path);
        abort_unless($root && $path && str_starts_with($path, $root.DIRECTORY_SEPARATOR) && is_file($path) && mime_content_type($path) === 'image/jpeg', 404);
        return response()->file($path, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function remove(Request $request, int $account)
    {
        $account = $this->account($request, $account);
        $result = Cache::lock('telegram-account-removal:'.$account->id, 45)->get(function () use ($request, $account) {
            $shared = $account->users()->where('users.id', '!=', $request->user()->id)->exists();
            if (!$shared) {
                $removed = $this->bridge('/accounts/'.$account->id.'/remove');
                abort_unless($removed['removed'] ?? false, 502, 'The account could not be disconnected.');
            }
            DB::transaction(function () use ($request, $account, $shared) {
                $account->users()->detach($request->user()->id);
                if (!$shared) {
                    $account->update(['status' => 'removed', 'phone_e164' => null, 'last_seen_at' => null]);
                    DB::table('crm_outbound_commands')->whereIn('crm_conversation_id', $account->conversations()->select('id'))
                        ->whereIn('status', ['queued', 'processing', 'sending'])->update(['status' => 'unknown', 'error' => 'Account removed before delivery was confirmed.', 'updated_at' => now()]);
                }
            });
            $key = $this->key($request, $account);
            Cache::forget($key); Cache::forget($key.':method'); Cache::forget($key.':phone');
            return ['removed' => true, 'shared' => $shared];
        });
        abort_if($result === false, 409, 'Account removal is already in progress.');
        return response()->json($result)->header('Cache-Control', 'no-store');
    }
}
