# Venue data and coordinates

`src/venues/terrace.ts` is the typed, data-only venue definition. Units: meters, seconds, linear source gain; +x is right, +y is up, −z is toward the booth. Listener yaw is degrees about y. All eight listening positions share an ear height of 1.65 m. Cameras use an elevated offset from each ear position for marker navigation, rather than pretending the camera is the ear location.

Metadata defines identity, display name, dimensions and assumption text. Boundaries define a plane axis/value and material; omitted boundaries are open. Materials define low/mid/high energy absorption. Speakers define ID, position, forward unit orientation, main/sub/fill type, input channel (0=L, 1=R, 2=mono), linear gain, ±1 polarity, seconds of processing delay, and enabled state. Crossovers, sub trim, crowd absorption and tail parameters are in the bounded Settings interface.

Positions have ID, display name, point and description. Default visual camera target/offset is derived from the point and yaw. Crowd placement is deterministically generated inside the dance-floor bounds; lighting is currently procedural scene geometry. These visual parameters are implementation constants, not yet a full external venue JSON schema.

`validateVenue` checks positive dimensions, unique speaker IDs and finite positions/gains/delays on import, with actionable error text. TypeScript checks structure. This is intentionally a small validated internal format; it does not yet promise safe loading of arbitrary external JSON. Expand runtime validation before adding venue import UI.

To add a venue, clone the definition, change boundaries, source coordinates and positions, validate it, then supply matching architecture in `scene/Venue.tsx`. Speakers and listening markers automatically use the shared acoustic coordinates. The current terrace shell includes bespoke decorative geometry, so a new shape needs a visual architecture adapter as well as data. No UI rewrite or changes to pressure/crossover functions should be necessary.
