<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class RequireRetailPermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->attributes->get('retail_user');
        [$module, $action] = array_pad(explode('.', $permission, 2), 2, '');

        $allowed = $user && DB::table('user_roles')
            ->join('role_permissions', 'role_permissions.role_id', '=', 'user_roles.role_id')
            ->join('permissions', 'permissions.id', '=', 'role_permissions.permission_id')
            ->where('user_roles.user_id', $user->id)
            ->where('permissions.module', $module)
            ->where('permissions.action', $action)
            ->exists();

        if (!$allowed) {
            return new JsonResponse(['success' => false, 'message' => 'You do not have permission to perform this action'], 403);
        }

        return $next($request);
    }
}
