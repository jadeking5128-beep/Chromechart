# ChromeShip — Courier Workspace

Static, no-key, no-subscription courier rate comparison and shipment-record workspace.

## Render configuration
- Service type: Static Site
- Repository: https://github.com/jadeking5128-beep/Chromechart
- Branch: courier-platform
- Root directory: courier-platform
- Build command: echo "ChromeShip static app ready"
- Publish directory: .

## Current operating mode
- Records and courier rate cards are stored in the current browser localStorage.
- Rate cards are editable sample values, not official carrier tariffs.
- Rate comparison is a local calculation.
- Shipment creation generates an internal reference only; it does not book a parcel or create an official AWB.
- Tracking events are manually entered; no live carrier tracking feed is connected.
- JSON backup/restore, CSV export, and printable draft labels are included.

## Limitations
A static free deployment without an authorized database or carrier integrations cannot provide shared multi-user persistence, live carrier quotations, automatic courier booking, pickup scheduling, or live carrier tracking. Do not represent local estimates or records as confirmed carrier services.

Avoid entering sensitive customer information into this local demo workspace. Browser data is not synchronized and may be removed if browser storage is cleared.
