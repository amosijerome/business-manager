<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\RetailApiController;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class NotificationApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_notification_list_is_paginated_and_tenant_scoped(): void
    {
        $this->insertNotification(12, 5, 'Unread');
        $this->insertNotification(12, null, 'Business shared');
        $this->insertNotification(13, null, 'Other business');
        $this->insertNotification(null, null, 'Global');

        $response = app(RetailApiController::class)->notifications($this->request(12, 5, [
            'page' => 1,
            'limit' => 2,
        ]));
        $body = $response->getData(true);

        $this->assertSame(3, $body['pagination']['total']);
        $this->assertSame(2, count($body['data']));
        $this->assertSame(['page' => 1, 'limit' => 2, 'total' => 3, 'pages' => 2], $body['pagination']);
    }

    public function test_notification_mutations_cannot_change_another_business_notification(): void
    {
        $otherBusinessId = $this->insertNotification(13, null, 'Other business');

        $response = app(RetailApiController::class)->markNotificationRead(
            $this->request(12, 5),
            $otherBusinessId
        );

        $this->assertSame(404, $response->getStatusCode());
        $this->assertFalse((bool) DB::table('notifications')->where('id', $otherBusinessId)->value('is_read'));
    }

    private function insertNotification(?int $businessId, ?int $userId, string $title): int
    {
        return (int) DB::table('notifications')->insertGetId([
            'business_id' => $businessId,
            'user_id' => $userId,
            'type' => 'system',
            'title' => $title,
            'message' => $title,
            'is_read' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function request(int $businessId, int $userId, array $query = []): Request
    {
        $request = Request::create('/api/notifications', 'GET', $query);
        $request->attributes->set('retail_user', (object) [
            'id' => $userId,
            'business_id' => $businessId,
        ]);
        return $request;
    }
}
