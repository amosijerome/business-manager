<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateRetailApi
{
    public function handle(Request $request, Closure $next): Response
    {
        $plainToken = $request->bearerToken();

        if (!$plainToken) {
            return new JsonResponse(['success' => false, 'message' => 'Unauthenticated'], 401);
        }

        $token = DB::table('api_access_tokens')
            ->where('token_hash', hash('sha256', $plainToken))
            ->where('token_type', 'access')
            ->where('expires_at', '>', now())
            ->first();

        if (!$token) {
            return new JsonResponse(['success' => false, 'message' => 'Unauthenticated'], 401);
        }

        $user = DB::table('users')
            ->where('id', $token->user_id)
            ->where('status', 'active')
            ->first();

        if (!$user) {
            return new JsonResponse(['success' => false, 'message' => 'Unauthenticated'], 401);
        }
        $businessIsActive = DB::table('businesses')
            ->where('id', $user->business_id)
            ->where('status', 'active')
            ->exists();
        if (!$businessIsActive) {
            return new JsonResponse(['success' => false, 'message' => 'This business account is not active'], 403);
        }

        $request->attributes->set('retail_user', $user);
        $request->attributes->set('retail_token_hash', hash('sha256', $plainToken));

        return $next($request);
    }
}
