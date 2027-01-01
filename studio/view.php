<?php
// The authenticated studio controller includes this view after checking the mode.
if (!defined('FITNESS_STUDIO_AUTHORIZED') || FITNESS_STUDIO_AUTHORIZED !== true) {
    http_response_code(404);
    exit;
}
?>
