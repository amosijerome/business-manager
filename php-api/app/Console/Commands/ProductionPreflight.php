<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

class ProductionPreflight extends Command
{
    protected $signature = 'app:production-preflight';

    protected $description = 'Check required production configuration without revealing secrets';

    public function handle(): int
    {
        $checks = [
            'APP_ENV is production' => config('app.env') === 'production',
            'APP_DEBUG is disabled' => config('app.debug') === false,
            'APP_KEY is configured' => is_string(config('app.key'))
                && strlen((string) config('app.key')) >= 32
                && !str_contains((string) config('app.key'), 'replace_with'),
            'APP_URL uses HTTPS with a public hostname' => $this->isPublicHttpsUrl((string) config('app.url')),
            'Database is configured for MySQL' => config('database.default') === 'mysql'
                && filled(config('database.connections.mysql.host'))
                && filled(config('database.connections.mysql.database'))
                && filled(config('database.connections.mysql.username'))
                && filled(config('database.connections.mysql.password')),
            'Mail delivery is configured' => $this->mailDeliveryConfigured(),
            'Session cookies are HTTPS-only' => config('session.secure') === true,
            'CORS allows only HTTPS origins' => $this->corsOriginsUseHttps(),
        ];

        $failures = [];
        foreach ($checks as $label => $passed) {
            if ($passed) {
                $this->line("<info>PASS</info> {$label}");
            } else {
                $this->line("<error>FAIL</error> {$label}");
                $failures[] = $label;
            }
        }

        if ($failures !== []) {
            $this->newLine();
            $this->error(count($failures) . ' production configuration check(s) failed.');

            return self::FAILURE;
        }

        $this->newLine();
        $this->info('Production configuration checks passed.');

        return self::SUCCESS;
    }

    private function isPublicHttpsUrl(string $url): bool
    {
        $parts = parse_url($url);

        return is_array($parts)
            && ($parts['scheme'] ?? null) === 'https'
            && filled($parts['host'] ?? null)
            && !in_array(strtolower($parts['host']), ['localhost', '127.0.0.1', '::1'], true);
    }

    private function mailDeliveryConfigured(): bool
    {
        $mailer = config('mail.default');
        if (!is_string($mailer) || in_array($mailer, ['log', 'array'], true)) {
            return false;
        }

        if ($mailer === 'smtp' && !filled(config('mail.mailers.smtp.host'))) {
            return false;
        }

        return filter_var(config('mail.from.address'), FILTER_VALIDATE_EMAIL) !== false;
    }

    private function corsOriginsUseHttps(): bool
    {
        $origins = config('cors.allowed_origins', []);
        if (!is_array($origins) || $origins === []) {
            return false;
        }

        foreach ($origins as $origin) {
            if (!is_string($origin) || parse_url($origin, PHP_URL_SCHEME) !== 'https') {
                return false;
            }
        }

        return true;
    }
}
