# Local dev / test image. Same PHP minor version as the cPanel server (8.3), so composer resolves
# packages that will actually run there.
FROM php:8.3-cli
RUN apt-get update \
    && apt-get install -y --no-install-recommends git unzip libzip-dev \
    && docker-php-ext-install zip pdo_mysql \
    && rm -rf /var/lib/apt/lists/*
# OPcache, like the server: without it every request re-reads thousands of files over the slow
# Windows-to-Docker mount (8-14 s per request). Changed files are still picked up within a second.
RUN docker-php-ext-enable opcache \
    && printf 'opcache.enable_cli=1\nopcache.revalidate_freq=1\n' > /usr/local/etc/php/conf.d/dev-opcache.ini
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /app
