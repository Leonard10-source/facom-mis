<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">
        <title>FACOM MIS</title>
        <link rel="icon" type="image/jpeg" href="{{ asset('brand/logo_facom.jpeg') }}">
        <link rel="apple-touch-icon" href="{{ asset('brand/logo_facom.jpeg') }}">
        {{-- CSS is imported from main.jsx; listing it here too makes Vite preload the same file twice. --}}
        @vite(['resources/js/main.jsx'])
    </head>
    <body>
        <div id="root"></div>
    </body>
</html>
