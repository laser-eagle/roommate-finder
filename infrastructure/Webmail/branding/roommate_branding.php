<?php
/** Roommate Finder branding for the self-hosted Roundcube interface. */
class roommate_branding extends rcube_plugin
{
    public function init()
    {
        $this->add_hook('render_page', [$this, 'render']);
    }

    public function render($args)
    {
        $this->include_stylesheet('mail.css');
        return $args;
    }
}
