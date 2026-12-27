<?php
/** @var array $_ */
?><!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8">
		<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
		<title>RopeCanvas</title>
		<link rel="icon" href="<?php p($_['icon']); ?>" type="image/svg+xml">
<?php foreach ($_['styles'] as $style): ?>
		<link rel="stylesheet" href="<?php p($style); ?>">
<?php endforeach; ?>
		<script type="module" nonce="<?php p($_['cspNonce']); ?>" src="<?php p($_['script']); ?>"></script>
	</head>
	<body>
		<div id="root" data-user="<?php p($_['user']); ?>" data-dav="<?php p($_['dav']); ?>" data-token="<?php p($_['token']); ?>" data-files="<?php p($_['files']); ?>"></div>
	</body>
</html>
