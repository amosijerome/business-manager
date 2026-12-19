<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('api_access_tokens', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->char('token_hash', 64)->unique();
            $table->string('token_type', 16);
            $table->timestamp('expires_at');
            $table->timestamps();
            $table->index(['user_id', 'token_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('api_access_tokens');
    }
};
