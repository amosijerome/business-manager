<?php

$frontendOrigin = env('FRONTEND_URL', 'http://localhost:5173');
$developmentOrigins = in_array(env('APP_ENV', 'production'), ['local', 'testing'], true)
    ? ['http://localhost:5173', 'http://127.0.0.1:5173']
    : [];

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => array_values(array_unique(array_filter([$frontendOrigin, ...$developmentOrigins]))),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
