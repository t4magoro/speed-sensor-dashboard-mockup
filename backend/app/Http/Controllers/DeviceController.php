<?php

namespace App\Http\Controllers;

use App\Models\Point;
use Illuminate\Http\Request;

/**
 * The device API (README "API perangkat"): each point's controller signs in with its own bearer token
 * (`php artisan point:token P01`). No session, no CSRF. The device keeps a pass in its queue until it gets a 200,
 * drops a batch on 422, and retries anything else, so 422 is only for data that can never succeed.
 */
class DeviceController extends Controller
{
    public function heartbeat(Request $request)
    {
        $point = Point::fromToken($request);
        $data = $request->validate(['radar' => 'required|in:Normal,Siaga,Gangguan']);

        return ['config' => $point->heartbeat($data['radar'])];
    }

    public function passes(Request $request)
    {
        $point = Point::fromToken($request);
        $data = $request->validate([
            'passes' => 'required|array|min:1|max:500',
            'passes.*.uid' => 'required|string|max:64',
            'passes.*.time' => 'required|date',
            'passes.*.speed' => 'required|numeric|between:0,300',
            'passes.*.direction' => 'required|in:approaching,receding',
            'passes.*.distance' => 'required|numeric|between:0,500',
            'passes.*.lane' => 'nullable|integer|between:1,8',
            'passes.*.track' => 'nullable|string|max:32',
            'passes.*.plate' => 'nullable|string|max:16',
            'passes.*.photo' => 'nullable|file|mimes:jpg,jpeg|max:2048',
        ]);

        return $point->record($data['passes']);
    }
}
