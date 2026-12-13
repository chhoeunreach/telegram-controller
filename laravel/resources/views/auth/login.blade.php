<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Super Admin Sign In · Telegram CRM Enterprise</title>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 24px;
            background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%);
            color: #f8fafc;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        }
        main {
            width: 100%;
            max-width: 440px;
            padding: 36px 32px;
            background: rgba(30, 41, 59, 0.95);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 20px;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(16px);
        }
        .logo-row {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 8px;
        }
        .logo-icon {
            width: 44px;
            height: 44px;
            border-radius: 12px;
            background: linear-gradient(135deg, #2AABEE 0%, #229ED9 100%);
            display: grid;
            place-items: center;
            color: white;
            font-weight: 700;
            font-size: 20px;
            box-shadow: 0 4px 12px rgba(42, 171, 238, 0.35);
        }
        h1 {
            margin: 0;
            font-size: 22px;
            font-weight: 700;
            letter-spacing: -0.02em;
            color: #ffffff;
        }
        .sub {
            color: #94a3b8;
            font-size: 13.5px;
            margin-top: 4px;
            margin-bottom: 24px;
        }
        .super-admin-banner {
            display: flex;
            align-items: center;
            gap: 8px;
            background: rgba(16, 185, 129, 0.12);
            border: 1px solid rgba(16, 185, 129, 0.3);
            border-radius: 10px;
            padding: 10px 14px;
            margin-bottom: 20px;
            font-size: 12.5px;
            color: #34d399;
        }
        .super-admin-banner strong {
            color: #ffffff;
        }
        label {
            display: block;
            margin-top: 16px;
            font-size: 13px;
            font-weight: 500;
            color: #cbd5e1;
        }
        input {
            width: 100%;
            margin-top: 6px;
            padding: 12px 14px;
            background: rgba(15, 23, 42, 0.8);
            border: 1px solid #334155;
            border-radius: 10px;
            color: #f8fafc;
            font: inherit;
            font-size: 14px;
            outline: none;
            transition: all 0.15s ease;
        }
        input:focus {
            border-color: #38bdf8;
            box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.18);
        }
        .btn-submit {
            width: 100%;
            margin-top: 22px;
            padding: 12px 16px;
            background: #2563eb;
            color: white;
            border: 0;
            border-radius: 10px;
            font: inherit;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.15s ease;
            box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
        }
        .btn-submit:hover {
            background: #1d4ed8;
        }
        .divider {
            display: flex;
            align-items: center;
            text-align: center;
            margin: 20px 0 16px;
            color: #64748b;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .divider::before, .divider::after {
            content: '';
            flex: 1;
            border-bottom: 1px solid #334155;
        }
        .divider span {
            padding: 0 10px;
        }
        .btn-bypass {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 12px 16px;
            background: linear-gradient(135deg, #059669 0%, #10b981 100%);
            color: white;
            text-decoration: none;
            border: 0;
            border-radius: 10px;
            font: inherit;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.15s ease;
            box-shadow: 0 4px 14px rgba(16, 185, 129, 0.3);
        }
        .btn-bypass:hover {
            filter: brightness(1.08);
            transform: translateY(-1px);
        }
        .credentials-pill {
            margin-top: 20px;
            padding: 12px;
            background: rgba(15, 23, 42, 0.6);
            border: 1px dashed #334155;
            border-radius: 10px;
            font-size: 12px;
            color: #94a3b8;
            line-height: 1.6;
        }
        .credentials-pill code {
            background: rgba(255, 255, 255, 0.1);
            color: #38bdf8;
            padding: 2px 6px;
            border-radius: 4px;
            font-family: monospace;
            font-size: 12px;
        }
        .error {
            background: rgba(239, 68, 68, 0.15);
            border: 1px solid rgba(239, 68, 68, 0.3);
            color: #f87171;
            padding: 10px 14px;
            border-radius: 8px;
            font-size: 13px;
            margin-bottom: 16px;
        }
    </style>
</head>
<body>
<main>
    <div class="logo-row">
        <div class="logo-icon">⚡</div>
        <div>
            <h1>Telegram CRM</h1>
            <div class="sub">Enterprise Administration Console</div>
        </div>
    </div>

    <div class="super-admin-banner">
        <span>👑</span>
        <div><strong>Super Admin Mode:</strong> Bypass all restrictions & access all accounts</div>
    </div>

    @if ($errors->any())
        <div class="error" role="alert">{{ $errors->first() }}</div>
    @endif

    <form method="post" action="/login">
        @csrf
        <label for="email">Admin Email / Username</label>
        <input id="email" name="email" type="text" value="{{ old('email', 'admin@example.test') }}" autocomplete="username" required autofocus>
        
        <label for="password">Password</label>
        <input id="password" name="password" type="password" value="admin123" autocomplete="current-password" required>
        
        <button type="submit" class="btn-submit">Sign in as Super Admin</button>
    </form>

    <div class="divider">
        <span>OR 1-CLICK ACCESS</span>
    </div>

    <form method="post" action="/login/bypass">
        @csrf
        <button type="submit" class="btn-bypass">
            <span>⚡</span>
            <span>Super Admin Instant Bypass (Auto-Login)</span>
        </button>
    </form>

    <div class="credentials-pill">
        <div><strong>Default Super Admin Credentials:</strong></div>
        <div>Email: <code>admin@example.test</code> (or <code>admin</code>)</div>
        <div>Password: <code>admin123</code></div>
    </div>
</main>
</body>
</html>
