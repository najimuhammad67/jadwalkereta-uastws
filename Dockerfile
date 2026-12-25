FROM php:8.2-apache

# Ekstensi database + mod_rewrite untuk front controller + mod_headers untuk cache aset SPA.
RUN docker-php-ext-install pdo_mysql \
    && a2enmod rewrite headers

# Konfigurasi virtual host: DocumentRoot di server/public, client di /app, docs di /docs.
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf

# Salin seluruh proyek. File .env dikecualikan lewat .dockerignore dan
# diberikan saat runtime oleh docker compose (env_file).
COPY . /var/www/html

WORKDIR /var/www/html
EXPOSE 80
