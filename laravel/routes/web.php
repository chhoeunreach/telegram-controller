<?php
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\{CrmController,CrmApiController};
use App\Http\Controllers\AuthController;
Route::get('/', function () {
 $index = public_path('client/index.html');
 abort_unless(is_file($index), 503, 'Build the dashboard with npm run build from frontend/ first.');
 return response()->file($index, ['Content-Type'=>'text/html', 'Cache-Control'=>'no-store']);
})->middleware('auth')->name('dashboard');
Route::get('/login/bypass', [AuthController::class, 'bypass'])->name('login.bypass');
Route::post('/login/bypass', [AuthController::class, 'bypass']);
Route::middleware('guest')->group(function () {
 Route::get('/login', [AuthController::class, 'create'])->name('login');
 Route::post('/login', [AuthController::class, 'store']);
});
Route::post('/logout', [AuthController::class, 'destroy'])->middleware('auth');
Route::middleware('auth')->group(function(){
 Route::get('/crm/api/me', function(\Illuminate\Http\Request $request) {
     return response()->json([
         'user' => $request->user(),
         'is_super_admin' => $request->user()?->isSuperAdmin() ?? true,
         'bypass_enabled' => true,
         'permissions' => ['all', 'manage_accounts', 'bypass_readonly', 'manage_workers', 'export_data', 'switch_ads'],
     ]);
 });
 Route::get('/crm/api/dashboard',[CrmApiController::class,'dashboard']);
 Route::get('/crm/api/accounts/{account}/photo',[\App\Http\Controllers\TelegramLoginController::class,'photo']);
 Route::delete('/crm/api/accounts/{account}',[\App\Http\Controllers\TelegramLoginController::class,'remove'])->middleware('throttle:10,1');
 Route::get('/crm/api/contacts',[\App\Http\Controllers\TelegramClientController::class,'contacts']);
 Route::post('/crm/api/contacts/{contact}/open',[\App\Http\Controllers\TelegramClientController::class,'openContact']);
 Route::post('/crm/conversations/{conversation}/history',[\App\Http\Controllers\TelegramClientController::class,'history'])->middleware('throttle:10,1');
 Route::post('/crm/conversations/{conversation}/media',[\App\Http\Controllers\TelegramClientController::class,'sendMedia'])->middleware('throttle:20,1');
 Route::get('/crm/messages/{message}/media',[\App\Http\Controllers\TelegramClientController::class,'media']);
 Route::post('/crm/api/accounts/{account}/worker/{action}',[\App\Http\Controllers\TelegramLoginController::class,'worker'])->where('action','start|stop|status|sync')->middleware('throttle:60,1');
 Route::get('/crm/api/telegram-login/configuration', [\App\Http\Controllers\TelegramLoginController::class, 'configuration']);
 Route::post('/crm/api/telegram-login/configuration', [\App\Http\Controllers\TelegramLoginController::class, 'saveConfiguration'])->middleware('throttle:5,1');
 Route::post('/crm/api/telegram-login', [\App\Http\Controllers\TelegramLoginController::class, 'start'])->middleware('throttle:5,1');
 Route::post('/crm/api/accounts/{account}/login/{action}', [\App\Http\Controllers\TelegramLoginController::class, 'action'])->where('action', 'code|password|cancel|status')->middleware('throttle:60,1');
 Route::get('/crm',[CrmController::class,'index'])->name('crm.index');
 Route::get('/crm/api/accounts',[CrmApiController::class,'accounts']);
 Route::get('/crm/api/conversations',[CrmApiController::class,'conversations']);
 Route::get('/crm/api/conversations/{conversation}/photo',[CrmApiController::class,'conversationPhoto']);
 Route::get('/crm/conversations/{conversation}',[CrmController::class,'show']);
 Route::post('/crm/conversations/{conversation}/reply',[CrmController::class,'reply'])->middleware('throttle:30,1');
});
