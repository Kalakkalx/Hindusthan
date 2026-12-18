# Hindusthan Don on GitHub Pages

Extract the ZIP and commit its contents with index.html in the publishing folder. Keep filenames and capitalization intact. In Settings → Pages, select Deploy from a branch and choose that branch and folder. Use the HTTPS Pages URL. No build step is needed.

## Chatterbox

The game uses Firebase Realtime Database REST directly. In the kalakkal1-d6e19 Firebase console, open Realtime Database → Data → hindusthanDon → players. Each random browser ID holds a name. New signups post a system message to General. Existing registrations are not announced. The supplied Chatterbox client hides and removes expired messages after 48 hours from submission. Chat pruning or moderation can remove them earlier. Physical cleanup requires a connected client with delete access. The separate player record has no automatic expiry. Delete records in the console as needed.

Names are remembered per browser and origin. Clearing site data or using another browser creates a new registration. A failed write retries after one minute, on reconnect or on reload. Check the browser console for HTTP errors. A successful PATCH returns 204 in the Network panel.

## Permissions before launch

The game sends an unauthenticated multi-path PATCH. Both hindusthanDon/players/<id> and messages/don_<randomId> must allow the write or neither change is committed. Check the existing General rules allow system messages with type, text, timestamp and expiresAt, and allow cleanup. Do not enable root writes. Test with a nickname after deployment and check General. No Chatterbox code changes are needed for the supplied client. If needed, merge this example under the existing rules object, preserving other Chatterbox rules. Test in the Rules Playground. Parent read/write grants override child restrictions. Check those grants first and avoid granting public access at the root.

```json
{
  "hindusthanDon": {
    "players": {
      ".read": false,
      "$id": {
        ".write": "$id.matches(/^[a-f0-9]{32}$/) && newData.exists() && (!data.exists() || data.child('name').val() === newData.child('name').val())",
        ".validate": "newData.hasChildren(['name'])",
        "name": {
          ".validate": "newData.isString() && newData.val().length > 0 && newData.val().length <= 32"
        },
        "$other": { ".validate": false }
      }
    }
  }
}
```

This allows a new record or an identical retry. Anyone can submit fabricated entries. For abuse resistance, use a rate-limited backend or Firebase Authentication with ownership checks before scaling up. Treat all names as untrusted text.
