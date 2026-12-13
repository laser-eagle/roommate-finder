<?php
// Self-hosted Roundcube configuration. No mailbox passwords belong in this file.
$config = [];
$config['db_dsnw'] = 'sqlite:////var/lib/roommate-webmail/roundcube.sqlite?mode=0600';
require '/etc/roommate-webmail/secret.inc.php';
$config['cipher_method'] = 'AES-256-CBC';
$config['imap_host'] = 'ssl://127.0.0.1:993';
$config['smtp_host'] = 'tls://127.0.0.1:587';
$config['smtp_user'] = '%u';
$config['smtp_pass'] = '%p';
$config['smtp_helo_host'] = 'mail.roommatefinder.eu';
$tls = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true,
    'allow_self_signed' => false, 'peer_name' => 'mail.roommatefinder.eu',
    'cafile' => '/etc/ssl/certs/ca-certificates.crt']];
$config['imap_conn_options'] = $tls;
$config['smtp_conn_options'] = $tls;
$config['imap_timeout'] = 10;
$config['smtp_timeout'] = 15;
$config['imap_vendor'] = 'dovecot';
$config['username_domain'] = 'roommatefinder.eu';
$config['login_lc'] = 2;
$config['login_username_filter'] = '/^[a-z0-9._+-]+(?:@roommatefinder\.eu)?$/i';
$config['auto_create_user'] = true;
$config['identities_level'] = 3;
$config['force_https'] = true;
$config['trusted_host_patterns'] = ['^mail\.roommatefinder\.eu$'];
$config['enable_installer'] = false;
$config['session_lifetime'] = 30;
$config['session_samesite'] = 'Lax';
$config['session_name'] = 'rfmail_session';
$config['session_auth_name'] = 'rfmail_auth';
$config['session_storage'] = 'db';
$config['login_rate_limit'] = 5;
$config['login_autocomplete'] = 2;
$config['x_frame_options'] = 'sameorigin';
$config['product_name'] = 'Roommate Finder Mail';
$config['display_product_info'] = 1;
$config['skin'] = 'elastic';
$config['skin_logo'] = [
    'login' => 'https://mail.roommatefinder.eu/static.php/plugins/roommate_branding/logo.svg',
    'login[dark]' => 'https://mail.roommatefinder.eu/static.php/plugins/roommate_branding/logo-dark.svg',
    '*' => 'https://mail.roommatefinder.eu/static.php/plugins/roommate_branding/mark.svg',
    '*[dark]' => 'https://mail.roommatefinder.eu/static.php/plugins/roommate_branding/mark.svg',
    '[small]' => 'https://mail.roommatefinder.eu/static.php/plugins/roommate_branding/mark.svg',
    '[small-dark]' => 'https://mail.roommatefinder.eu/static.php/plugins/roommate_branding/mark.svg',
    '[favicon]' => 'https://mail.roommatefinder.eu/static.php/plugins/roommate_branding/mark.svg',
];
$config['layout'] = 'widescreen';
$config['mail_pagesize'] = 50;
$config['drafts_mbox'] = 'Drafts';
$config['sent_mbox'] = 'Sent';
$config['trash_mbox'] = 'Trash';
$config['junk_mbox'] = 'Junk';
$config['archive_mbox'] = 'Archive';
$config['create_default_folders'] = true;
$config['draft_autosave'] = 60;
$config['max_message_size'] = '25M';
$config['show_images'] = 0;
$config['enable_spellcheck'] = false;
$config['dont_override'] = ['enable_spellcheck', 'identities_level', 'smtp_host', 'imap_host'];
$config['plugins'] = ['archive', 'attachment_reminder', 'markasjunk', 'zipdownload', 'roommate_branding', 'password'];
$config['temp_dir'] = '/var/lib/roommate-webmail/temp/';
$config['log_dir'] = '/var/log/roommate-webmail/';
$config['log_logins'] = true;
$config['log_session_id'] = 0;
$config['smtp_log'] = false;
$config['imap_debug'] = false;
$config['smtp_debug'] = false;
$config['session_debug'] = false;

