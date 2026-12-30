<?php
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$file = dirname(dirname(__DIR__)).$uri;
if ($uri !== '/' && is_file($file)) return false;
http_response_code(404);
echo 'not found';
