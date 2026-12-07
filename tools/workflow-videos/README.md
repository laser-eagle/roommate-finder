# Record Roommate Finder workflows in Win11VM

Run the recorder from PowerShell on the Windows development host. Firefox runs in Win11VM and uses the application and Mailpit on the host. Each run creates one synthetic renter account and sends verification mail to its two test addresses.

[Watch the workflow videos](../../docs/workflow-videos/index.html)

| Video | What to look for |
| --- | --- |
| [Create an account](../../docs/workflow-videos/01-registration.webm) | The renter submits the registration form and sees **Check your email**. |
| [Activate the account](../../docs/workflow-videos/02-email-activation.webm) | The renter opens the link from the delivered Mailpit message and sees **Your account is active**. A single-message viewer shows only this run’s email. |
| [Sign in and sign out](../../docs/workflow-videos/03-password-session.webm) | The renter opens **Personal details**, reloads the page, and signs out. Opening **Personal details** again requires sign-in. |
| [Find a home within budget](../../docs/workflow-videos/04-home-search.webm) | A $1,200 limit returns no private rooms. At $1,300, the Ballard listing shows an estimated monthly cost of $1,265 and a separate $400 deposit. |
| [Save and revisit a shortlist](../../docs/workflow-videos/05-saved-homes.webm) | The signed-in renter saves two homes, reloads **Saved homes** in the same tab, and removes one. Only the other home remains after another reload. |
| [Change the sign-in email](../../docs/workflow-videos/06-sign-in-email.webm) | The renter adds a second address, follows its verification email, makes it primary, and uses it to sign in again. |

The housing videos use the web app’s sample Seattle listings. Saved homes persist in the current browser tab.

## Run the recorder

1. Install the workspace dependencies, build the project, and start the [local development stack](../../docs/local-development.md). Confirm that the site opens at `https://roommatefinder.local/` and Mailpit is running on host port `38025`.
2. Start **Win11VM** in VirtualBox. The guest needs Windows, VirtualBox Guest Additions, and a NAT adapter with access to the host at `10.0.2.2`. The recorder uses Guest Control and needs no interactive desktop login.
3. From the repository root, run the following command. Supply a Windows guest account and the path to its existing VirtualBox password file. Keep that file outside the repository.

```powershell
.\tools\workflow-videos\record-win11.ps1 -GuestUser '<guest-user>' -PasswordFile 'C:\private\guest-password-file'
```

For repeat runs, set `ROOMMATE_VIDEO_GUEST_USER` and `ROOMMATE_VIDEO_GUEST_PASSWORD_FILE` in your shell, then run the script without arguments.

The host prepares the project's Playwright version of Firefox. The first run may download it. The guest uses a temporary Firefox installation that trusts the project's public development CA. The recorder removes the temporary runtime and VirtualBox shares when it finishes.

## Watch the recordings

Open the `index.html` path printed by the script. Each successful run has its own folder under `.temp/workflow-videos/`. The gallery and its WebM files can be copied together and opened offline.

The script checks the account responses, listing costs, and shortlist contents as the renter completes each workflow. Firefox starts playback of every clip and checks its dimensions and duration. The guest writes the video metadata to `manifest.json`.

## Update the docs gallery

To publish a complete new run, copy the reviewed WebM files, `index.html`, and `manifest.json` from the run folder into `docs/workflow-videos/`. For a new workflow, add a link to its WebM file in the table above so the docs build includes it. Run `pnpm dev:panel` to rebuild the local docs site. Open the gallery and select the workflow to check playback.
