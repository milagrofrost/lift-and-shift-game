# Home lights for Lift & Shift

The game can show the floor's mood on your lights: green while all is quiet, yellow, orange and red as trouble builds,
red and white flashing during an outage or breach, a rainbow when you finish a client. It calls a Home Assistant
webhook with one level whenever that changes; Home Assistant decides what each level looks like.

| Level | When | Suggested look (WLED) |
| --- | --- | --- |
| `idle` | Main menu, credits | Dim solid blue |
| `ok` | Playing, nothing wrong | Solid green |
| `warn` | Trouble coming: a patch at half its cycle, a small leak | Yellow, slow Breathe |
| `trouble` | A fire, a non-gold outage, a jam, an escalation, a VP hunting you | Orange, faster Breathe |
| `doom` | A big or gold fire, a leak about to breach | Red, fast Breathe |
| `alert` | An outage, a burned-out or failed cloud app, a breach | Blink red and white, 3 flashes a second or slower |
| `win` | Client finished, the review, retiring | Rainbow |
| `fired` | Fired | Dim red, slow Breathe |

Pausing leaves the lights as they are.

The blueprint can also switch other lights off during an alert (**Switch off during an alert**): the room goes dark
with only the alarm left, and they go back exactly as they were when the alert ends, when the game closes or when it
stops checking in.

## When the game is gone

While the game is open it repeats the current level every 30 seconds, and closing it sends `bye`. The blueprint's
**rest preset** (your everyday look, like a rainbow) comes back on `bye`, or when nothing has arrived for
**Back to rest after** minutes (2 by default), which covers a crash, a closed laptop or a dropped connection. Leave the
rest preset empty to keep the lights as the game left them. The repeats never restart an effect: the automation only
switches presets when the level changed.

## Set it up

1. **WLED presets.** In WLED, save a preset for each level named `LaS Idle`, `LaS OK`, `LaS Warn`, `LaS Trouble`,
   `LaS Doom`, `LaS Alert`, `LaS Win` and `LaS Fired` (or use your own names and change them in the blueprint).
2. **Blueprint.** In Home Assistant: Settings → Automations & scenes → Blueprints → Import blueprint, and paste
   `https://github.com/milagrofrost/lift-and-shift-game/blob/main/homeassistant/lift-and-shift-lights.yaml`.
   Create an automation from it: pick a long random webhook ID, your WLED's Preset select
   (Settings → Devices & services → WLED → the device → Preset), and a rest preset.
3. **In the game**, open the terminal and type:
   ```
   lights url https://your-home-assistant.example.com
   lights hook <your webhook ID>
   lights test
   lights on
   ```

`lights` on its own shows the settings; `lights forget` clears them. They're saved in this browser only.

## Why https

The live game is served over https, and browsers don't let an https page call a plain `http://` address (mixed
content), even one on your own network. So the game needs Home Assistant's https address: Nabu Casa, your own domain
with a certificate, or a tunnel. If Home Assistant sits behind a login (such as Cloudflare Access), let the webhook path
through, or allow your home IP. Recent Chrome can ask to allow a local `http://` address ("access devices on your local
network"); `lights test` says whether it got through. Playing a copy of the game served over plain http also works.

The call is fire-and-forget, so Home Assistant needs no CORS settings, and the game can only tell whether something
answered. If `lights test` says something answered but nothing changed, open the automation's traces in Home Assistant.

The webhook ID is the only secret: anyone who has it can change these lights, nothing else.
