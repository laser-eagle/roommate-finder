<?php
/** Connect Roundcube's password UI to the restricted local mailbox broker. */
class rcube_roommate_password
{
    public function save($current, $new, $username)
    {
        $rcmail = rcmail::get_instance();
        if ($username !== $rcmail->get_user_name()) {
            return PASSWORD_ERROR;
        }
        $socket = @stream_socket_client('unix:///run/roommate-mail-password/change.sock', $code, $error, 3);
        if (!$socket) {
            return PASSWORD_CONNECT_ERROR;
        }
        stream_set_timeout($socket, 10);
        $request = json_encode(['username' => $username, 'current' => $current, 'new' => $new]);
        if ($request === false) {
            fclose($socket);
            return PASSWORD_ERROR;
        }
        $request .= "\n";
        $offset = 0;
        while ($offset < strlen($request)) {
            $written = fwrite($socket, substr($request, $offset));
            if (!$written) {
                fclose($socket);
                return PASSWORD_CONNECT_ERROR;
            }
            $offset += $written;
        }
        $response = fgets($socket, 2048);
        fclose($socket);
        $result = $response === false ? null : json_decode($response, true);
        if (is_array($result) && ($result['ok'] ?? false) === true) {
            return PASSWORD_SUCCESS;
        }
        return ['code' => PASSWORD_ERROR,
            'message' => $result['message'] ?? 'Password changes are temporarily unavailable.'];
    }
}
