<?php
declare(strict_types=1);
// Public first paint only. The existing session API resolves the member view.
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: private, no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: SAMEORIGIN');
if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit;
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;
define('FITNESS_API',true);
require_once __DIR__.'/fitness-pwa.php';
$pwa=fit_pwa_public();
function fit_brand_attr(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES|ENT_SUBSTITUTE, 'UTF-8');
}
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="<?=fit_brand_attr($pwa['theme'])?>">
<link rel="manifest" href="manifest.php">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="<?=fit_brand_attr($pwa['shortName'])?>">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="apple-touch-icon" href="app-icon.php?size=180&amp;v=<?=rawurlencode($pwa['iconVersion'])?>">
<link rel="icon" type="image/png" sizes="192x192" href="app-icon.php?size=192&amp;v=<?=rawurlencode($pwa['iconVersion'])?>">
<meta name="referrer" content="no-referrer">
<title>VP3 Fitness · See how you move</title>
<meta name="description" content="Explore 3D workout tracking with your phone or webcam. Preview VP3 exercises and sample routines, then sign in to track your workouts.">
<link rel="preload" as="image" href="vp3-splash-r12.png">
<link rel="stylesheet" href="dashboard.css?v=280">
<link rel="stylesheet" href="ai-panel.css?v=280">
<link rel="stylesheet" href="body15.css?v=280">
<link rel="stylesheet" href="capture15.css?v=280">
<link rel="stylesheet" href="home/landing.css?v=280">
<link rel="stylesheet" href="store.css?v=280">
<link rel="stylesheet" href="business.css?v=280">
<link rel="stylesheet" href="calendar.css?v=280">
<link rel="stylesheet" href="booking.css?v=280">
<link rel="stylesheet" href="food.css?v=331">
<link rel="stylesheet" href="nutrition29.css?v=290">
<link rel="stylesheet" href="meal-plan29.css?v=290">
<link rel="stylesheet" href="partners30.css?v=320">
<link rel="stylesheet" href="pwa.css?v=330">
<link rel="stylesheet" href="quick-add.css?v=330">
</head>
<body data-promote-install="<?=$pwa['install']?'1':'0'?>" data-app-name="<?=fit_brand_attr($pwa['name'])?>" data-icon-version="<?=fit_brand_attr($pwa['iconVersion'])?>">
<section id="loader" role="status" aria-live="polite">
 <div id="poster"><i></i><i></i><i></i><i></i></div>
 <div id="mainArt"><div class="laser"></div><div id="startupTrack"><i></i></div></div>
 <div id="loadingMode" hidden><div class="scan"><span></span></div><div class="modeIntro">
  <div class="logo"><strong>VP3</strong> FITNESS</div><div class="mono" id="loadStep"></div><h1 id="loadMode"></h1>
  <div class="modeTrack"><i></i></div>
 </div></div>
 <div id="loadRead"><span id="loadLabel">Opening VP3 Fitness</span><b id="loadPercent"></b></div>
 <button hidden id="loadCancel">Return to dashboard</button>
</section>
<div id="publicHome" hidden>
<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="symbols">
 <symbol id="i-play" viewBox="0 0 24 24"><path d="M6 4.8q0-2 1.8-1l13 7.2q1.8 1 0 2l-13 7.2Q6 21.2 6 19.2z" fill="currentColor" stroke="none"/></symbol>
 <symbol id="i-pause" viewBox="0 0 24 24"><path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor" stroke="none"/></symbol>
 <symbol id="i-menu" viewBox="0 0 24 24"><path d="M2 8h20M2 16h20"/></symbol>
 <symbol id="i-close" viewBox="0 0 24 24"><path d="m5 5 14 14m0-14L5 19"/></symbol>
 <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></symbol>
 <symbol id="i-layers" viewBox="0 0 24 24"><path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/></symbol>
 <symbol id="i-scan" viewBox="0 0 24 24"><path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M2 12h20"/><circle cx="12" cy="12" r="5"/></symbol>
 <symbol id="i-camera" viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/></symbol>
 <symbol id="i-food" viewBox="0 0 24 24"><path d="M3 3v6q0 3 3 3t3-3V3M6 3v18M20 21V3q-6 3-6 11h6"/></symbol>
 <symbol id="i-pulse" viewBox="0 0 24 24"><path d="M1 13h5l4-10 4 18 4-11 2 3h3"/></symbol>
 <symbol id="i-team" viewBox="0 0 24 24"><circle cx="8" cy="8" r="4"/><path d="M1 21v-1a7 6 0 0 1 14 0v1m0-17a4 4 0 0 1 0 8m2 2q6 1 6 7"/></symbol>
 <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></symbol>
 <symbol id="i-check" viewBox="0 0 24 24"><path d="m4 12 5 5 11-11"/></symbol>
 <symbol id="i-chart" viewBox="0 0 24 24"><path d="M4 21v-7m8 7V8m8 13V3"/></symbol>
 <symbol id="i-max" viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></symbol>
 <symbol id="i-reset" viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></symbol>
</svg>
<header>
 <div class="wrap bar">
  <a class="home-wordmark" href="#home" data-route="home" aria-label="VP3 Fitness home"><span>VP3</span> FITNESS</a>
  <nav id="navigation" aria-label="Explore Fitness">
   <a href="#equipment" data-route="equipment">Equipment</a><a href="#how" data-route="how">How it works</a><a href="#routines" data-route="routines">Routines</a><a href="#shop" data-route="shop" class="shop-link">Shop</a><a href="#appointment" data-route="appointment">Appointments</a><a class="mobile-create" href="#register" data-route="register">Create account</a>
  </nav>
  <div class="actions">
   <a class="signin" href="#login" data-route="login">Sign in</a>
   <a class="btn primary" href="#register" data-route="register">Create account</a>
   <button id="menu" class="square" aria-label="Open menu" aria-expanded="false" aria-controls="navigation"><svg><use href="#i-menu"/></svg></button>
  </div>
 </div>
</header>
<main id="top">
 <section id="cover" aria-labelledby="motion-title">
  <div class="hero-img"></div>
  <div class="wrap home-hero">
   <div class="lead">
    <div class="eyebrow"><span class="slashes"></span> 3D motion tracking</div>
    <h1 id="motion-title">See how<br><em>you move.</em></h1>
    <p>Turn your camera into a 3D workout mirror. See your form, follow a routine and track your progress.</p>
    <div class="row">
     <button class="btn primary" data-demo="0"><svg><use href="#i-play"/></svg>Watch 3D demo</button>
     <a class="btn outline" href="#routines" data-route="routines">Explore routines</a>
    </div>
   </div>
  </div>
 </section>
 <section id="equipment" class="band">
  <div class="wrap studio">
   <div class="left">
    <div class="eyebrow"><svg><use href="#i-scan"/></svg> Equipment demo</div>
    <h2 id="studio-title">See it in 3D.</h2>
    <p class="intro">Switch between equipment and standing exercises. Slow down the replay to see how the 3D model moves.</p>
    <div class="options" id="stations" role="group" aria-label="Select equipment"></div>
    <div class="station-info" aria-live="polite"></div>
    <a href="#shop" data-route="shop" class="under shop-link">Shop equipment →</a>
   </div>
   <div id="player"></div>
  </div>
 </section>
 <section id="how" class="band">
  <div class="wrap">
   <div class="heading"><div class="eyebrow"><span class="slashes"></span> How it works</div><h2>Your workouts, coaching and meals.</h2></div>
   <div id="modes"></div>
  </div>
 </section>
 <section id="routines" class="band">
  <div class="wrap">
   <div class="routineHeading">
    <div class="eyebrow"><span class="slashes"></span> Sample routines</div>
    <h2 id="routine-title">Find your rhythm.</h2>
   </div>
   <div class="filters" role="group" aria-label="Filter sample routines"></div>
   <div class="sessions"></div>
  </div>
 </section>
 <section id="membership" class="band">
  <div class="wrap join">
   <div>
    <div class="eyebrow"><span class="slashes"></span> Membership</div>
    <h2>Pick up where<br>you left off.</h2>
    <p>Save your routines and compare your last 7 or 30 days of activity in one place.</p>
    <div class="row"><a class="btn primary" href="#register" data-route="register">Create account</a>
    <a class="under" href="#login" data-route="login">Sign in</a></div>
   </div>
   <div class="faq">
    <details open><summary>What do I need to get started?</summary><p>Use a computer with a webcam, or scan a QR code to use your phone as the camera. Start with a standing move and enough space to fit your whole body in view.</p></details>
    <details><summary>Do I need the frame or incline chair?</summary><p>Standing exercises work without either one. Choose the frame and ball or incline chair in the demo to see how each setup changes the workout.</p></details>
    <details><summary>What does the muscle color show?</summary><p>Highlights show estimated muscle engagement based on the motion of the 3D model. A camera can’t measure muscle activation directly.</p></details>
    <details><summary>Can I train with someone remotely?</summary><p>Yes. Invite a coach to share live joint movement. You can see both 3D figures together while your coach’s video stays on their device.</p></details>
   </div>
  </div>
 </section>
</main>
<footer><div class="wrap"><a class="home-wordmark" href="#home" data-route="home" aria-label="VP3 Fitness home"><span>VP3</span> FITNESS</a><div class="footlinks26"><a href="#shop" data-route="shop">Shop</a><a href="#appointment" data-route="appointment">Appointments</a><a href="#contact" data-route="contact">Contact</a><a href="#membership" data-route="membership">Membership</a></div></div></footer>
<dialog aria-labelledby="dialogTitle"><div class="box"></div><button class="close" aria-label="Close"><svg><use href="#i-close"/></svg></button></dialog>
</div>
<div id="fitnessStore" hidden></div>
<div id="shell" hidden>
 <header class="mast">
  <div class="mastInner">
   <button class="logo" data-route="home" aria-label="VP3 Fitness dashboard"><strong>VP3</strong> FITNESS</button>
   <div class="mastRight" id="mastRight"></div>
  </div>
 </header>
 <main id="view"></main>
 <footer><span class="mono">VP3 Fitness &nbsp; / &nbsp; R33.1</span><button data-route="account" id="syncSummary">Device storage</button></footer>
</div>
<div id="room" hidden></div>
<div id="notice" hidden role="status"></div>
<noscript>VP3 Fitness needs JavaScript to run the studio.</noscript>
<script src="fitness-account.js?v=330"></script>
<script src="ai-panel.js?v=290"></script>
<script src="calibration32.js?v=320"></script>
<script src="capture15.js?v=320"></script>
<script src="progress15.js?v=320"></script>
<script src="food-staples.js?v=281"></script>

<script src="meal-storage29.js?v=330"></script>
<script src="food-editor29.js?v=331"></script>
<script src="nutrition29.js?v=290"></script>
<script src="nutrition-share29.js?v=290"></script>
<script src="meal-plan29.js?v=290"></script>
<script src="food.js?v=331"></script>
<script src="body15.js?v=330"></script>
<script src="home/landing.js?v=281"></script>
<script src="store.js?v=280"></script>
<script src="business.js?v=280"></script>
<script src="booking.js?v=280"></script>
<script src="calendar.js?v=280"></script>
<script src="partners30.js?v=320"></script>
<script src="pwa.js?v=330"></script>
<script src="quick-add.js?v=330"></script>
<script src="dashboard.js?v=331"></script>
</body>
</html>
