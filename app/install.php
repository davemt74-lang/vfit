<?php
ini_set('display_errors','0');
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
if ($_SERVER['REQUEST_METHOD']==='POST') {
    header('Content-Type: application/json; charset=utf-8');
    if (PHP_VERSION_ID<80100) {
        echo '{"ok":true,"installed":false,"ready":false,"checks":[{"label":"PHP 8.1 or later","detail":"Choose PHP 8.1 or later for fitness.vp3.me in cPanel.","pass":false}]}';
        exit;
    }
    define('FITNESS_API',true);
    try {
        require __DIR__.'/fitness-auth.php';
        require __DIR__.'/fitness-installer.php';
        fit_install();
    } catch (Throwable $e) {
        http_response_code(503);
        echo '{"ok":false,"error":"Setup could not finish. Check PHP, the private folder and MySQL permissions, then reload this page."}';
    }
    exit;
}
if ($_SERVER['REQUEST_METHOD']!=='GET' && $_SERVER['REQUEST_METHOD']!=='HEAD') {
    header('Allow: GET, HEAD, POST'); http_response_code(405); exit;
}
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Set up VP3 Fitness · R28</title>
<link rel="icon" href="vp3-splash-r12.png">
</head>
<body>
<link rel="stylesheet" href="install.css?v=280">
<script src="install.js?v=280" defer></script>
<header class="setupHeader">
  <div class="wordmark"><strong>VP3</strong> FITNESS</div>
  <span class="setupLabel">Site setup</span>
  <span class="setupVersion">R28</span>
</header>
<main id="installer">
  <aside class="setupRail" aria-label="Installation progress">
    <div class="setupPhoto" aria-hidden="true"></div>
    <ol id="setupSteps">
      <li aria-current="step"><span>01</span>Server<small> checks</small></li>
      <li><span>02</span><small>MySQL </small>database</li>
      <li><span>03</span>Admin<small> account</small></li>
    </ol>
  </aside>
  <div class="setupContent">
    <noscript>Enable JavaScript and reload to set up VP3 Fitness.</noscript>
    <div class="stepCount" id="stepCount">Step 1 of 3</div>
    <section id="serverStep" aria-labelledby="serverTitle">
      <h1 id="serverTitle" tabindex="-1">Server checks</h1>
      <p id="checkStatus" role="status">Checking PHP, storage and database support…</p>
      <ul id="serverResults" aria-label="Server requirements"></ul>
    </section>
    <section id="databaseStep" aria-labelledby="databaseTitle" hidden>
      <h1 id="databaseTitle" tabindex="-1">Connect MySQL</h1>
      <p>Create an empty database and a dedicated user in cPanel. Give that user all privileges on the Fitness database only.</p>
      <form id="databaseForm" method="post" autocomplete="off">
        <div class="dbHost">
          <label>Database host<input type="text" name="host" value="localhost" required autocapitalize="none" spellcheck="false" aria-describedby="hostHint"></label>
          <label>Port<input type="number" name="port" inputmode="numeric" min="1" max="65535" value="3306" placeholder="3306"></label>
        </div>
        <p id="hostHint" class="fieldNote">Keep localhost and port 3306 for a standard cPanel setup.</p>
        <label>Database name<input type="text" name="database" required placeholder="account_fitness" autocapitalize="none" spellcheck="false" aria-describedby="prefixHint"></label>
        <label>Database username<input type="text" name="username" required placeholder="account_user" autocapitalize="none" spellcheck="false" aria-describedby="prefixHint"></label>
        <p id="prefixHint" class="fieldNote">Include the account prefix shown in cPanel for both names.</p>
        <label>Database password<input type="password" name="password" autocomplete="off" required></label>
      </form>
    </section>
    <section id="adminStep" aria-labelledby="adminTitle" hidden>
      <h1 id="adminTitle" tabindex="-1">Create the first admin</h1>
      <p>This account manages members, AI providers and connected sites. Setup closes once you create it.</p>
      <p id="engineStatus" class="connected"></p>
      <form id="adminForm" method="post">
        <label>Display name<input type="text" name="name" autocomplete="name" required maxlength="64"></label>
        <label>Email address<input type="email" name="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label>Admin password<input type="password" name="password" autocomplete="new-password" aria-describedby="adminHint" required></label>
        <p id="adminHint" class="fieldNote">Use 12–72 bytes. Choose a different password from the database password.</p>
        <label>Confirm admin password<input type="password" name="confirm" autocomplete="new-password" required></label>
      </form>
    </section>
    <section id="doneStep" aria-labelledby="doneTitle" hidden>
      <svg class="doneIcon" width="58" height="58" viewBox="0 0 56 56" fill="none" aria-hidden="true"><circle cx="28" cy="28" r="27" fill="currentColor"/><path d="M16 29l8 8 17-18" stroke="#10160e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <h1 id="doneTitle" tabindex="-1">Fitness is ready</h1>
      <p id="doneText">Your admin account is ready. You can now open the dashboard.</p>
    </section>
    <div id="installError" role="alert" hidden></div>
    <div class="setupActions">
      <button id="checkAgain" class="secondary" hidden>Check again</button>
      <button id="continueSetup" class="primary" hidden>Continue to database</button>
      <button id="toServer" class="secondary" hidden>Back</button>
      <button id="connectDatabase" class="primary" type="submit" form="databaseForm" hidden>Test connection</button>
      <button id="toDatabase" class="secondary" hidden>Back</button>
      <button id="createAdmin" class="primary" type="submit" form="adminForm" hidden>Create admin account</button>
      <a href="./" id="openFitness" class="primary" hidden>Open VP3 Fitness</a>
    </div>
  </div>
</main>
</body></html>
