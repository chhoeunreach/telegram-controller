<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\TelegramWorkerController;

Route::post('/{account}/events', [TelegramWorkerController::class, 'event']);
Route::post('/{account}/claim', [TelegramWorkerController::class, 'claim']);
Route::post('/{account}/commands/{command}', [TelegramWorkerController::class, 'complete']);
