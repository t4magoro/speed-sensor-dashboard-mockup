<?php

namespace App\Http\Controllers;

use App\Commands;
use App\Workspace;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Support\Facades\Auth;

/** The dashboard's reads and writes (src/data/api.ts). */
class WorkspaceController extends Controller implements HasMiddleware
{
    public static function middleware(): array
    {
        // An account an Admin switched off loses its open session at the next poll, as in the mockup.
        return [function (Request $request, Closure $next) {
            if (! $request->user()->active) {
                Auth::guard('web')->logout();
                abort(401);
            }

            return $next($request);
        }];
    }

    public function me(Request $request)
    {
        return Workspace::access($request->user());
    }

    public function snapshot(Request $request)
    {
        return Workspace::snapshot($request->user(), (string) $request->query('cursor', ''));
    }

    public function command(Request $request)
    {
        $message = Commands::run($request->user(), $request->all());

        return ['message' => $message, 'access' => Workspace::access($request->user()?->fresh())];
    }
}
