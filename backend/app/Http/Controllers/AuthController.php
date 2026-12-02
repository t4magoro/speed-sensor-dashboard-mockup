<?php

namespace App\Http\Controllers;

use App\Workspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/** Session login for the dashboard (same domain, so a plain Laravel session cookie is enough). */
class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate(['email' => 'required|string', 'password' => 'required|string']);
        $email = strtolower(trim($data['email']));
        if (! Auth::attempt(['email' => $email, 'password' => $data['password'], 'active' => true])) {
            throw ValidationException::withMessages(['email' => 'Email atau kata sandi salah.']);
        }
        $request->session()->regenerate();

        return Workspace::access($request->user());
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
