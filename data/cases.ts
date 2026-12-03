export interface CaseStudy {
  slug: string;
  title: string;
  summary: string;
  techStack: string[];
  links?: { label: string; href: string }[];
  image?: string | { light: string; dark: string };
  problem: string;
  constraints: string[];
  solution: string;
  decisions: { title: string; rationale: string }[];
  outcome: string;
}

export const cases: CaseStudy[] = [
  {
    slug: "hosted-card-fields",
    title: "Hosted card fields: an SDK that does not trust the page it runs on",
    summary:
      "Card inputs rendered in cross-origin iframes, so a merchant's own JavaScript can style them, route focus between them and read their validation state — but never read a card number. The security claim is not asserted in a README: a test scans every message the merchant page can observe and fails if the card appears in any of them.",
    techStack: [
      "TypeScript",
      "Vite",
      "Playwright",
      "Vitest",
      "React 19",
      "MessageChannel",
      "postMessage",
      "CSP",
      "Node",
      "GitHub Actions",
    ],
    links: [{ label: "GitHub", href: "https://github.com/vladkvlchk/hosted-card-fields" }],
    image: "/hosted-card-fields.png",
    problem:
      "Every checkout that collects a card has the same problem: the merchant's page is one XSS away from harvesting card numbers, and that risk is inherited by everyone who integrates with them. The standard answer is hosted fields — Stripe Elements, Adyen secure fields, Braintree hosted fields — where the inputs live in iframes on the provider's origin and the merchant's JavaScript never touches the value. I wanted to build that, because it inverts the usual frontend trust model: the page hosting your code is the attacker. It is also hard for an unusual reason. The difficulty is not the volume of code, it is that the browser deliberately forbids everything that would make it easy. You cannot style a cross-origin iframe from the parent, so the styling API has to become a serialisable contract. You cannot read the input's value, so validation must live inside and only metadata may leave. Tab does not move between iframes the way users expect, so the entire traversal has to be synthesised by hand. ARIA relationships cannot cross a document boundary, so labels and error announcements need a bridge. Each of those has an obvious answer that works in a demo and is wrong in production.",
    constraints: [
      "The merchant page is untrusted by assumption. Not malicious — but one XSS away from it, and the whole design is worthless if an XSS'd page can still read a card.",
      "The frame bundle ships zero runtime dependencies. Every dependency inside that iframe is a supply-chain path into the only context that sees complete card numbers.",
      "Three separate frames have to feel like one form: tab order, auto-advance, backspace across boundaries, and a CVC whose required length is decided by the card number in a different frame.",
      "The merchant needs to style the fields to match their checkout, which means accepting CSS from an untrusted party and running it inside the trusted context.",
      "Errors must be announced to screen readers, but error text may never contain the value that produced it — the natural way to write an error message is the leak.",
      "Nothing here is worth building if the security property is only claimed. It had to be verifiable on every commit.",
    ],
    solution:
      "Three iframes on a separate origin, each holding one input. The handshake starts on the global message bus and immediately moves to a private MessageChannel; once the port is transferred the global listener is removed, so no other script on the merchant page can observe or forge field traffic. Only a fixed shape crosses to the parent — valid, empty, complete, focused, brand, last4, and an error code from an enum — and the message parser rejects any object carrying keys outside it. The value itself lives in the uncontrolled DOM input and is never copied into module scope. Styling is an allowlist of nine typographic properties applied through the CSSOM, with rejections reported to the merchant's console rather than silently dropped. Focus traversal is synthesised: a field intercepts Tab at its boundary, tells the parent which direction, and the parent decides whether the next stop is a sibling frame or one of the merchant's own inputs. Tokenization inverts the usual flow — each frame posts its own value to a collect endpoint on its own origin, and the tokenize call the merchant makes carries nothing but a group id, because the server already holds the parts. The whole thing is verified by 97 tests, 36 of them driving two real origins in Playwright.",
    decisions: [
      {
        title: "The parent is the attacker, so it is never asked who it is",
        rationale:
          "The frame has to know which site is embedding it, and every obvious source for that is controlled by the site itself: a query parameter, a postMessage, the referrer. `window.location.ancestorOrigins` is different — the browser populates it and the embedding page cannot forge it. That is what the field checks before it boots, and what it reports to the server at collect time so the publishable key can be validated against the merchant's registered domains. This is what stops someone lifting a key out of a page's source and mounting the fields on their own site. Two details matter. Firefox does not implement ancestorOrigins, so the fallback is document.referrer — weaker, because a referrer policy can suppress it, which is exactly why the authoritative check is server-side. And origins are compared by string equality only: endsWith('sdk.example.com') matches evil-sdk.example.com, and includes matches https://evil.com/#sdk.example.com. There is no safe shorthand, so the comparison function only knows how to test two strings for equality.",
      },
      {
        title: "Styling is the real attack surface, so it is an allowlist",
        rationale:
          "The merchant needs the fields to match their checkout, which means running their CSS inside the one context that sees card numbers. Nine typographic properties are permitted. Everything else is rejected, and each rejection is a specific attack rather than tidiness. Any url() is an exfiltration channel and pulls a remote resource into the trusted frame. position and transform let a merchant slide the real input off-screen and render a convincing fake in its place. opacity and visibility let them make the real input invisible while the user types into it. A remote @font-face leaks which characters were typed through unicode-range requests. Values are also checked for the substrings that break out of a declaration, and applied with setProperty rather than by building a CSS string, so the browser validates each pair. One deliberate softness: a merchant who passes one bad property still gets a working, correctly styled field plus a console warning naming exactly what was dropped. Silent stripping is how a styling API becomes impossible to debug.",
      },
      {
        title: "Tab does not cross an iframe, so the traversal is built by hand",
        rationale:
          "The browser tabs out of an iframe into the next element of the parent document. It will not tab into a sibling frame. So each field intercepts Tab at its edge, preventDefaults, and posts the direction to the parent, which decides where focus goes and tells that frame to focus itself with the caret at the right end. Getting the boundary cases right is most of the work: Shift+Tab has to reverse through the whole group, tabbing past the CVC has to reach the merchant's own next control rather than looping back — a group that traps focus fails WCAG 2.1.1 outright — and backspace with the caret at position zero has to return to the previous field with the caret at the end. That last one is the single most common complaint about hosted fields: the user deletes back to the start and hits a wall. Auto-advance fires on completion rather than at a digit count, because Amex is 15 and some UnionPay are 19. Eight Playwright tests drive this across three real origins, because none of it can be proven with a mock.",
      },
      {
        title: "I designed a CVC leak, and the fix was a channel I could not read",
        rationale:
          "People paste whole card details out of password managers, so a paste into the number field is split across all three. The first version routed the split digits back through the parent: the card frame sent the CVC to the SDK, which forwarded it to the CVC frame. That hands the merchant page a CVC — precisely the thing the architecture exists to prevent. It is worth being blunt about how it happened, because it was not a moment of carelessness: having one message broker was genuinely simpler, and in the moment of writing it that convenience quietly outweighed the security property. The fix is that the SDK creates a MessageChannel and transfers one port to each frame. Brokering a connection does not grant the ability to read it, because a transferred port is neutered in the sender's context. The overflow message type no longer exists anywhere in the protocol, and there is now a test asserting the parent never observes a prefill message at all.",
      },
      {
        title: "My security test was fake twice, and the second way was worse",
        rationale:
          "A security test that cannot fail is worse than no test, so I verified each one by deliberately breaking the implementation. The first exfiltration test read window.__crossed from the top frame — but each frame has its own global, and the fields publish from inside their iframes, so the one direction that actually carries card data was never being examined. A mutation leaking the PAN on every message passed all eight tests. That failure is the obvious kind. The second is the one I would not have predicted: after the fields could talk directly to each other, the scan started flagging the sibling channel's CVC traffic as an exfiltration. It is not — a transferred port is unreadable by the parent. But a false positive there pushes you toward routing CVC digits through the parent to make a test go green, which is the exact bug I had just fixed. The scan now instruments the parent's receive path, which is precisely the merchant's observable surface, and a guard fails the run if no field-originated message was captured at all. A third mutation found something too: with the style allowlist disabled, the test asserting a url() makes no network request still passed, because the frame's CSP refuses it independently. The test was crediting the wrong mechanism, which is how a defence layer gets deleted in a future refactor.",
      },
      {
        title: "What this does not stop, stated plainly",
        rationale:
          "A compromised merchant page can still capture cards. An attacker with XSS on the checkout can overlay a transparent input above the iframe, position the real frame off-screen and render a fake, or simply not load the SDK at all. No amount of iframe isolation prevents that, because the attacker controls the page the user is looking at — Stripe cannot solve it either. Hosted fields reduce the standing PCI scope of a well-behaved merchant; they do not make an XSS'd checkout safe. The partial mitigations are built anyway: the frame refuses to complete on synthetic input by requiring event.isTrusted, watches its own intersection ratio, and the server validates the ancestor origin. The project is not PCI certified and does not make anyone compliant, and that sentence is in the README in those words. Naming the attack you cannot stop is more convincing than implying there isn't one.",
      },
    ],
    outcome:
      "97 tests green in CI: 61 unit and 36 driving two real origins in Playwright. The centrepiece is a scan that records every message the merchant page can observe and every request it makes, then asserts the test card appears in none of them — which turns the whole premise from a claim into a property the pipeline enforces on every push. Five security controls are verified by mutation, each one broken by hand to confirm the suite goes red: a PAN smuggled onto a tolerated message, a CVC routed to the parent, the style allowlist disabled, the server's origin check removed, and token reuse permitted. The frame bundle has zero runtime dependencies, no source maps in production, and a CSP of default-src 'none'. Alongside that: Mastercard's 2221-2720 range that ramps written before 2017 miss, a card treated as valid through the last day of its expiry month rather than the date itself, and caret preservation that counts digits rather than characters because the separators move when the number is regrouped. The thing I would tell someone starting this: the interesting part was never the iframes. It was that two of my three security tests were wrong, and the only reason I know is that I broke the code on purpose to watch them fail.",
  },
  {
    slug: "trading-ui-irreversible-actions",
    title:
      "Building a trading interface for actions that cannot be undone",
    summary:
      "A spot trading UI where every button press spends real money and nothing can be rolled back. Modelling the whole flow as an explicit state machine — including the state where hop one succeeded and hop two failed — turned a class of impossible-to-debug UI bugs into transitions I could name and render.",
    techStack: [
      "React 19",
      "TypeScript",
      "Next.js",
      "useReducer",
      "Discriminated unions",
      "Wagmi",
      "Viem",
      "Privy",
      "Tailwind CSS",
    ],
    links: [
      { label: "Live demo", href: "https://hyperliquid-assets-router.vercel.app" },
      { label: "GitHub", href: "https://github.com/vladkvlchk/hyperliquid-assets-router" },
    ],
    image: "/hyperliquid-dex.png",
    problem:
      "This is the same project as the Hyperliquid router case below, seen from the interface side. The routing and signing problem was 'can a trade execute at all'. This one is 'can a person be trusted to press this button', and it is the harder half. A trading UI breaks the assumption most React interfaces are built on: that the user can undo. There is no undo here. A filled order is filled, and a multi-hop swap that dies between hops leaves the user holding an intermediary token they never wanted. On top of that, every number on screen is an estimate derived from an orderbook that was accurate when it was fetched and may not be now, and the user reads that number and then authorises a trade against it. The first version had the shape every tutorial teaches — a handful of useState booleans for isLoading, isExecuting, error, result. Within a day it could show a success panel while a request was still in flight, and it had no way at all to represent 'two of three hops completed', because that state had never been named. The bug was not in the logic. The bug was that the state space allowed combinations that cannot exist.",
    constraints: [
      "Every action costs real money and none of them can be reversed, so an ambiguous UI state is a financial bug, not a cosmetic one.",
      "Prices come from a live orderbook and go stale between fetch and execute — the interface must never present a stale estimate as if it were a quote.",
      "Multi-hop trades execute as separate sequential orders, so partial failure is a normal outcome and not an exception.",
      "Users arrive in one of several unready states — no wallet, wrong chain, no trading agent approved, market data still loading — and each needs a different next action, not a greyed-out button.",
      "The exchange rejects orders under $10 and requires size rounded to each pair's decimal precision, so validation had to happen before the user commits, not as a server error afterwards.",
    ],
    solution:
      "The whole flow is one reducer over a discriminated union of eight states: idle, discovering, route_found, no_route, error, executing, executed, execution_error. Each state carries exactly the data that state can have — executing carries the route and an optional currentHop, executed carries the result, no_route carries the two tokens that failed to connect — so the render path reads state.status and gets back a payload that is guaranteed to exist. There is no isLoading boolean anywhere and no way to be executing and executed at once. Multi-hop execution reports progress by dispatching HOP_PROGRESS as each hop confirms, and the result type distinguishes completed from partial: partial carries the list of hops that did succeed plus the one that failed, which is what lets the UI tell a user exactly which token they are now holding instead of showing a generic failure. The route estimate walks real orderbook levels rather than multiplying by a mid price — filling against bids or asks in sequence, volume-weighting the average, and extrapolating at the worst level when the book runs thin — and the pathfinder attaches structured warnings (stale_data, low_liquidity, high_slippage, long_route) with an info/warn/error severity that the banner renders directly. The action button is not one button with a disabled prop: it is a precondition ladder that returns a different control for each unready state, so a user who cannot trade is always told what to do next.",
    decisions: [
      {
        title: "A discriminated union, so impossible states cannot be rendered",
        rationale:
          "Four independent booleans describe sixteen combinations, and in a trading UI perhaps six of them are real. The rest are bugs waiting for a slow network. Replacing them with a union of eight named states does two things at once. It deletes the invalid combinations at the type level — there is no value of RouteState that is both executing and executed, so no render path has to defend against it. And it forces every state to be named before it can be rendered, which is how 'two of three hops completed' got discovered: not in production, but while enumerating the union and finding I had no name for it. The reducer has no conditional logic at all, just a switch mapping each action to the state it produces, which means the entire legal transition graph is readable in one screen.",
      },
      {
        title: "Partial failure is a first-class result, not an error",
        rationale:
          "A three-hop swap is three separate orders. If the second fails, the first has already filled and the user is holding an intermediary token — USDC or HYPE — that they never asked for. Treating that as 'trade failed' is actively harmful: it tells the user nothing happened when in fact their balance has changed. So the multi-hop result type has three outcomes rather than two, and partial carries completedHops plus the failed one. The UI renders 'Partial Execution — 2 of 3 hops completed' with the specific hops listed, so the user can see what they now hold and decide what to do about it. This is the clearest example I have of a state that only exists because the domain is irreversible, and it would never have appeared from a boolean-shaped design.",
      },
      {
        title: "Chain hops on filled amounts, never on estimates",
        rationale:
          "The obvious way to run hop two is to feed it the amount hop one was predicted to produce. That is wrong every time, because the estimate came from an orderbook snapshot and the fill happened against the live book. The executor reads the actual totalSz and avgPx off each confirmed order and computes the next hop's input from those. It is a small change and it is the difference between a router that works on paper and one that survives a moving market. The same instinct shows up in size rounding: sizes are floored to the pair's decimal precision rather than rounded, because rounding up produces an order for slightly more than the user holds, which the exchange rejects at the worst possible moment.",
      },
      {
        title: "Estimates walk the book, and say so when they cannot be trusted",
        rationale:
          "Quoting mid price times amount is the standard shortcut and it lies as soon as the order is bigger than the top level. The estimator fills sequentially through bids or asks, volume-weights the result, and when the book has less depth than the order it extrapolates at the worst available level — a deliberately pessimistic number, because on this side of the trade an optimistic estimate is the one that hurts. What matters as much is what the interface admits. Route discovery emits structured warnings with a severity, including a stale_data warning computed from the orderbook's own timestamp that tells the user how many seconds old the quote is. The estimator also carries a comment naming what it does not model — the market impact of the user's own order. An estimate presented without its uncertainty is a quote, and this is not allowed to be a quote.",
      },
      {
        title: "The action button is a precondition ladder, not a disabled state",
        rationale:
          "A user can be blocked from trading for five different reasons: no wallet connected, connected to the wrong chain, no trading agent approved, market data still loading, or an incomplete order form. The lazy version is one button with disabled and a tooltip. Instead the component returns a different control for each rung — Connect Wallet, Switch to Arbitrum, Approve Trading Agent — so the blocked state always doubles as the fix. Only when every precondition is satisfied does the real execute button appear, labelled with what it will actually do, including the hop count for a multi-hop route. A disabled button tells the user they are stuck; a ladder tells them what to press.",
      },
      {
        title: "Where this connects to the rest of my thinking",
        rationale:
          "Two things here are the same lesson I keep arriving at from different directions. The first is that a race condition in a UI is almost always a state-modelling failure rather than a timing failure — I wrote about that separately in 'Your state updates are lying to you', and this project is where the argument came from. The second is the split between derived and authoritative data, which is exactly the trade I made on the other side of the stack in the indexer case: an estimate and a fill are different kinds of fact, and an interface that renders them identically is lying by omission. What this case still owes is a proper freshness contract — right now staleness is surfaced as a warning, but the estimate is not re-fetched or invalidated automatically when it ages past a threshold, which is the fix I would ship next.",
      },
    ],
    outcome:
      "Eight named states, one reducer, and no boolean flags anywhere in the execution path. The impossible renders the first version produced — a result panel over an in-flight request, a silent failure that had actually moved the user's balance — are not fixed so much as unrepresentable: there is no value of the state type that expresses them. Partial multi-hop execution reports which hops filled and which token the user is now holding. Estimates walk real orderbook depth and carry their own staleness, so the interface never presents a snapshot as a quote. The broader lesson transferred directly to everything I have built since: when a domain has no undo, the interface's job is not to prevent mistakes with confirmations, it is to make the true state of the system legible at every moment — including the states nobody wants to think about.",
  },
  {
    slug: "ascii-video-portfolio-background",
    title:
      "Engineering an ASCII video background: from MP4 to canvas at 79 KB gzipped",
    summary:
      "Custom Node + Canvas pipeline that turns a generated 240-frame MP4 into an ambient ASCII animation on the home page — a fraction of the bandwidth of a <video> tag, near-zero idle CPU, and fully theme-aware.",
    techStack: [
      "Next.js 16",
      "TypeScript",
      "React 19",
      "FFmpeg",
      "fluent-ffmpeg",
      "Canvas 2D",
      "requestAnimationFrame",
      "MutationObserver",
      "Tailwind CSS 4",
    ],
    links: [{ label: "Running on the home page", href: "/" }],
    problem:
      "I wanted ambient motion in the background of my portfolio home page — something memorable but not heavy. The obvious option was a looping <video> tag, but that ships a multi-megabyte payload, decodes through the browser's media stack with its own paint and compositor cost, refuses to theme with the rest of the page, and aesthetically clashes with the deliberately minimal monospace tone of a developer portfolio. I wanted an ASCII rendition of a generated clip — visually distinct, type-coherent with the surrounding copy, and deliberately small as a file artifact. The challenge: encode 240 frames of motion as text data, paint them into a canvas without dropping frames or burning CPU, and integrate the result as background art that respects theme, scroll, idle state, viewport size, and Retina pixel density.",
    constraints: [
      "Bandwidth budget on a portfolio is tight — viewers may bounce in seconds, so every KB on the critical path matters.",
      "Idle CPU usage must be near zero. This is decorative; it cannot fight the page for resources or burn mobile battery.",
      "Must look sharp on both Retina and standard displays without shipping per-DPR assets.",
      "Must track the site's light/dark toggle instantly, with no flash and no remount.",
      "The source clip carried a Gemini watermark sparkle in the bottom-right that had to disappear without leaving a visible hole in the lily silhouette behind it.",
      "Cannot block hydration — the animation must not delay the first paint of the actual hero copy.",
    ],
    solution:
      "Two halves. First, a Node script that uses fluent-ffmpeg to pipe the source MP4 through a drawbox filter (to mask the watermark in source pixel space), then a Lanczos downscale to a 120x40 cell grid, then format=gray to emit raw 8-bit luma samples. The script reads those bytes directly — no PNG round-trip — maps them through a 10-step brightness ramp (' .:!ilMW@U+2588'), and packs the output into a JSON blob with runs of three or more spaces inline-RLE-encoded as ~N|. Result: 410 KB raw, 79 KB gzipped on the wire. Second, a client React component fetches that JSON via requestIdleCallback, decodes each row's RLE once into memory, and paints the animation into a transparent canvas. Each glyph is drawn centered in its grid cell via textAlign: center + textBaseline: middle, so the row lands flush against the canvas edges (the natural fillText alternative leaves a ~4% inset gap on the right, which was an early bug that cropped both the watermark area and the lily's right-most tendrils). The animation uses requestAnimationFrame with a delta-time check that throttles to the source fps. A MutationObserver on <html> re-reads currentColor on theme toggle and repaints the active frame in place. Visibilitychange pauses the loop without time drift. On unmount, RAF is cancelled, listeners are removed, and the decoded frames array is zeroed out so V8 can GC the strings.",
    decisions: [
      {
        title: "Canvas + pre-encoded ASCII over an HTML5 <video> tag",
        rationale:
          "The same generated clip as an mp4 was ~1.8 MB even after a tight HandBrake pass — over 20 times the wire weight of the ASCII payload, plus a media-decode loop that is not free on lower-end devices. A <video> element cannot theme its content, cannot blend semantically with surrounding monospace type, and its compositor layer permanently promotes a portion of the page out of CPU paint into the GPU compositor, which is great for full-screen playback but wasteful for a 600x340 corner widget. The trade-off is fidelity — ASCII loses color and pixel detail — but for a deliberately stylised piece that is actually a feature. Rule of thumb I now use: full-bleed real-world footage or anything users will pause and seek stays as <video>; short-loop stylistic ambient art with a flat color palette becomes canvas ASCII.",
      },
      {
        title: "fluent-ffmpeg piped to stdout, no PNG round-trip",
        rationale:
          "Most ASCII video tutorials extract frames to disk as PNG then re-decode each one to read pixels. That is 240 file writes plus 240 PNG decompressions for no reason. Asking ffmpeg for -f rawvideo -pix_fmt gray gives back exactly what is needed — one 8-bit luma byte per pixel — over a single readable stream. The whole 240-frame extraction takes ~220 ms on this hardware, and the encode/RLE pass takes ~12 ms. For alternative tooling I evaluated: jp2a and ascii-image-converter are excellent for stills but cannot stream video at the resolution I needed; ImageMagick + a custom mapper works but is dramatically slower per frame; pure-JS PNG decoders (pngjs) add a real dependency and round-trip I do not need. fluent-ffmpeg here is just a thin spawn wrapper, and that is the right level of abstraction.",
      },
      {
        title: "Per-glyph fillText, not per-row",
        rationale:
          "The natural way to draw an ASCII row is ctx.fillText(rowString, 0, y) — fast, one call per row. The catch is that monospace advance is roughly 0.6 of font size, so the rightmost glyph of a 120-character row lands around 96% of canvas width, not at the edge. Invisible on a centered subject; very visible on a clip where the lily branches and the Gemini watermark hugged the right edge. Switching to textAlign: center + textBaseline: middle and drawing each glyph at the precise center of its grid cell costs ~120x40 = 4,800 fillText calls per frame x 24 fps = ~115k calls/sec, which modern Canvas 2D handles in 3-4 ms per frame with alpha: true. The right-edge alignment is now pixel-perfect. The lesson generalises: font advance metrics will not align to whatever grid you want — if you need a grid, draw a grid.",
      },
      {
        title: "Defer fetch to idle, pause on hidden, drop refs on unmount",
        rationale:
          "Loading and decoding a megabyte of strings on hydration is exactly the kind of work that delays first paint of the actual hero copy. The component defers fetch via requestIdleCallback with a 1500 ms timeout, with setTimeout(200) as a Safari fallback. A visibilitychange listener pauses the RAF when the tab is hidden and resets lastFrameTime on return so the animation does not fast-forward through skipped time. On unmount, RAF is cancelled, both listeners are removed, the MutationObserver is disconnected, and the frames array is reassigned to [] so the ~1 MB of decoded string data can be GC'd. None of these by themselves are heroic — they are table stakes for code that lives in a page someone has open in a tab they forgot about.",
      },
    ],
    outcome:
      "410 KB JSON / 79 KB gzipped on the wire, decoded once into ~1 MB of strings client-side and never re-allocated. Paint cost is ~3-4 ms per frame at 24 fps on a 1280x720 effective canvas, with the loop yielding ~98% idle between renders. Lighthouse scores did not move — no LCP delay (the canvas waits for idle), no CLS (it is aria-hidden, fixed-position, outside flow). It is running behind this page right now. The biggest lesson was the right-edge fillText cropping: a reminder that drawing primitives in Canvas 2D are sharper instruments than they look, and that the right time to verify pixel-level alignment is before you ship — not after the user with a generated source clip points at the missing sparkle in the bottom-right corner.",
  },
  {
    slug: "hyperliquid-asset-router",
    title: "Building a multi-hop DEX router for Hyperliquid spot trading",
    summary:
      "Developed a spot trading interface for Hyperliquid L1 with automatic route discovery, multi-hop execution, and an agent wallet pattern to bypass EIP-712 signing constraints.",
    techStack: [
      "Next.js",
      "TypeScript",
      "Wagmi",
      "Viem",
      "Privy",
      "Hyperliquid API",
      "Tailwind CSS",
    ],
    links: [
      { label: "GitHub", href: "https://github.com/vladkvlchk/hyperliquid-assets-router" },
      { label: "Live demo", href: "https://hyperliquid-assets-router.vercel.app" },
    ],
    problem:
      "Hyperliquid is a high-performance L1 built for derivatives trading, but its spot market lacked a user-friendly interface for swapping between assets. Users had to manually identify trading pairs, calculate routes through intermediary tokens (like USDC), and execute each hop separately. Worse, the exchange's signing scheme required chainId 1337 for trade actions, but browser wallets like MetaMask validate that the signing chainId matches the connected chain — Arbitrum (42161) in this case. Every trade attempt failed at the wallet level before reaching the exchange.",
    constraints: [
      "Wallet providers enforce EIP-712 chainId validation — there is no way to sign with chainId 1337 while connected to Arbitrum.",
      "Multi-hop routes had to execute sequentially, with each hop using the output of the previous one.",
      "Orderbook data had to be fresh for accurate price estimation, but fetching all pairs on every route search was too expensive.",
      "The solution had to work without requiring users to switch networks or use a custom wallet.",
    ],
    solution:
      "I implemented Hyperliquid's agent wallet pattern: a locally-generated ephemeral keypair that users approve once via a wallet signature (using chainId 42161, which MetaMask accepts). The agent key then signs all trade actions with chainId 1337 directly — no wallet popup, no chainId conflict. For routing, I built a BFS-based pathfinder that discovers the shortest path between any two tokens within 3 hops. To minimize API calls, the router checks for direct pairs first and only fetches orderbooks for relevant intermediary routes (via USDC or HYPE). Multi-hop trades execute sequentially, with each hop's output feeding into the next. The UI shows real-time price estimates, slippage warnings, and supports both market and limit orders with cancellation.",
    decisions: [
      {
        title: "Agent wallet pattern over network switching",
        rationale:
          "Asking users to add a custom network or switch chains breaks the flow and causes confusion. The agent wallet lets users stay on Arbitrum while the agent signs L1 actions in the background. The private key lives in localStorage, and I want to be precise about what that does and does not cost. An agent key cannot withdraw or transfer — its authority is bounded to placing and cancelling orders on the approving account, so the worst case is not theft of funds. The residual risk is real anyway: any XSS on the page can lift the key and trade the victim's balance into a loss, and localStorage offers no protection against a script already running in the origin. That is an accepted trade for a single-origin trading frontend with no third-party scripts, mitigated by scope limits and a visible revoke control rather than by the storage choice. Session-scoped storage or a key that expires would narrow the window further, and that is the next thing I would change.",
      },
      {
        title: "BFS routing over weighted Dijkstra",
        rationale:
          "For a 3-hop maximum, BFS finds the shortest path quickly without needing edge weights. A more sophisticated router would weight edges by spread and estimated slippage, but for the current pair set, fewer hops correlates well with lower slippage. This kept the implementation simple and fast.",
      },
      {
        title: "Selective orderbook fetching",
        rationale:
          "Initially the router fetched all orderbooks on every search, creating 20+ API requests. I optimized this by checking for a direct pair first (1 request), and only fetching 2-hop routes through common intermediaries if no direct path exists. This reduced average requests from 20+ to 2-4.",
      },
      {
        title: "State machine for trade execution",
        rationale:
          "Trade execution has multiple states: discovering, route_found, executing, executed, error. A reducer-based state machine makes transitions explicit and prevents impossible states like showing a result while still executing. It also made adding multi-hop progress tracking straightforward.",
      },
    ],
    outcome:
      "The router handles any token pair available on Hyperliquid spot, automatically finding routes through up to 3 hops. The agent wallet flow reduced friction significantly — users sign once and can execute unlimited trades without popups. Price estimates update in real-time from live orderbook data, and the UI warns about low liquidity or stale data. The architecture cleanly separates concerns: routing logic, exchange API, signing, and UI state are all independent modules. The project deepened my understanding of exchange-specific signing schemes and the tradeoffs in DEX routing.",
  },
  {
    slug: "onchain-indexer-zero-eth-calls",
    title:
      "Rewriting a chain indexer to zero on-chain reads: from a burned RPC quota to a free public endpoint",
    summary:
      "Arkenia's first indexer re-read contract state on every event and exhausted an Alchemy free tier in three days. Rebuilding it around event-sourced projection — deriving state instead of asking for it — took per-event RPC cost to zero and let both mainnet and testnet contours run on the free public Base endpoint.",
    techStack: [
      "TypeScript",
      "Node 20",
      "viem",
      "Fastify",
      "Drizzle ORM",
      "PostgreSQL",
      "PGlite",
      "Vitest",
      "Solidity",
      "Base L2",
      "Clean Architecture",
      "pm2",
    ],
    links: [
      { label: "Live (testnet)", href: "https://testnet.arkenia.xyz" },
      { label: "GitHub", href: "https://github.com/vladkvlchk/arkenia" },
    ],
    problem:
      "Arkenia is an onchain fundraising protocol on Base: believers deposit USDC into a refundable pool, the angel deploys capital which mints pro-rata cohort shares, returns are distributed across cohorts, and shares trade on a signature-based premarket. All of that needs an indexer — the chain can answer 'what is this campaign's pool total right now' cheaply, but not 'show me every account's activity across every campaign, ranked by time'. My first indexer worked and was completely wrong architecturally. It treated on-chain events as notifications rather than as data: every event handler called back into the contract to re-read the state it had just been told about. A single Deposited event triggered three recompute functions — recomputeCampaignStats (seven contract reads: creator, token, floor, ceil, totalRaised, returnedAmount, withdrawnAt), recomputeCreatorForCampaign (one more read), and recomputeUserInvestorStats (three aggregate SQL queries with joins over the whole events table) — plus a full Postgres scan of every event for that campaign just to count distinct investors into a Set. Eight eth_calls and a table scan, for one deposit. On top of that, every poll unconditionally called factory.getCampaigns() (an unbounded array read) plus two separate getLogs, and on Base with two-second blocks the 'has the head moved' check is true essentially always, so that fixed cost was paid every single cycle. It ate an Alchemy free tier in three days. My first fix was a one-line commit raising the poll interval from 15s to 60s — which is exactly the shape of fix you write when you have not yet understood the problem.",
    constraints: [
      "The running cost had to be zero, not 'small'. This is a self-funded project with two live contours; any design that needed a metered RPC to survive was disqualified.",
      "It handles real USDC. Users read a number and then sign a transaction against it, so 'cheap' could never mean 'approximately right'.",
      "The free public Base RPC caps eth_getLogs at a 1000-block range and rate-limits, so the design had to be bounded per request and polite under backoff.",
      "A crash or redeploy mid-batch must not lose events or double-count them — the indexer runs under pm2 and gets restarted for ordinary reasons.",
      "The contract's settlement is lazy and path-dependent: RAY fixed-point accumulators, floor division at every step, and an internal jump that skips ahead when a balance zeroes out. Any off-chain derivation has to reproduce it exactly, not approximately.",
      "Two contours (Base mainnet + Base Sepolia) run from one build selected purely by env, so the fix could not be a per-environment special case.",
    ],
    solution:
      "I inverted the data flow: the indexer no longer asks the chain anything about state, it derives state from the event log. The whole settlement math from CampaignV3.sol is transliterated into a pure TypeScript module (domain/projection.ts) — RAY = 1e27, multiplication always before division, floor everywhere, bigint end to end. Because TypeScript's BigInt division truncates toward zero and every quantity here is non-negative, `a * b / RAY` in TS is the same operation as `a * b / RAY` in Solidity. Grep the whole backend for readContract, multicall, eth_call or simulateContract and you get zero matches: the RPC surface collapsed to getBlockNumber for the head, getLogs for events, and getBlock for timestamps (deduped, fetched ten at a time, memoized in a Map that clears past 50k entries). Correctness then had to be bought back somewhere else. Recompute-from-source had been idempotent for free — replay any event and you get the same answer, because you re-read rather than accumulate. A projection accumulates deltas, so exactly-once delivery becomes mandatory rather than nice to have. That is a chain_events journal with a primary key of (chain_id, tx_hash, log_index) and an insertEventOnce that does onConflictDoNothing().returning() and gates application on whether a row was actually inserted. The whole batch — every event, every projection write, and the block cursor — commits inside a single Postgres transaction, so a process that dies mid-batch rolls back all three and refetches the identical range cleanly on restart. Two further passes trimmed what was left: one multi-address getLogs across [factory, ...knownCampaigns] instead of two separate calls, and a poll interval of 15 seconds. Both contours now run on https://mainnet.base.org and https://sepolia.base.org, and the keyed Alchemy endpoint was deleted from the config rather than downgraded.",
    decisions: [
      {
        title: "Derive state from events; never read contract state",
        rationale:
          "This is the whole case study in one line. An indexer that calls the contract is a cache with extra steps: it pays RPC to learn something the event log already told it, and its cost scales with events multiplied by the recompute fan-out rather than with events alone. Going from eight eth_calls per deposit to zero is not an optimisation, it is a different architecture — the old cost curve had a multiplier on it that no amount of tuning removes. The rule I use now: if an event handler makes a network call to the same chain that produced the event, the event schema is wrong or the projection is missing. Fix that, not the poll interval.",
      },
      {
        title: "The price of 'derive, don't ask' is a bit-exact transliteration",
        rationale:
          "Zero eth_calls is not free — you have just taken on the obligation to reimplement the contract's arithmetic in another language with another integer type, and to be wrong nowhere. That is why domain/projection.ts is a line-for-line mirror of CampaignV3.sol rather than an idiomatic TypeScript rewrite: same RAY constant, same operation order, same floor at each step, same `if (conv !== 0n)` guard so sub-unit conversions leave the balance untouched exactly as they do on-chain. The bit-exactness is not pedantry sitting next to the cost saving — it is what the cost saving is made of. Give up exactness and you are back to reading the contract to check yourself, which is the architecture you just left.",
      },
      {
        title: "Recompute is idempotent for free; a projection is not, so exactly-once became mandatory",
        rationale:
          "This is the trade nobody mentions when they tell you to stop calling the contract. The naive recompute design has one genuine virtue: it is trivially replay-safe. Re-process the same event twice and the answer is identical, because each handler re-reads the world rather than adding to it. A projection accumulates, so a duplicate event is a silent corruption. So the journal is not defensive plumbing bolted on afterwards, it is the thing that makes the cheap architecture legal: chain_events with a primary key of (chain_id, tx_hash, log_index), insertEventOnce doing onConflictDoNothing().returning(), and application gated on whether a row was truly inserted. Stated as a rule: recompute is expensive but forgiving, projection is cheap but demands exactly-once discipline. Choose the second only if you are willing to build the discipline.",
      },
      {
        title: "Two sources of truth on purpose — so the UI outlives its own backend",
        rationale:
          "The frontend reads live figures — pool total, cohort ledger, your position and claimable — straight from the contract via wagmi, never from the API. The indexer owns only what the chain answers badly: history, activity feeds, cross-account aggregation. Two sources of truth for one protocol is normally a smell. Here it is a split along the axis of what each side is actually good at, and it buys three things at once. Point reads are issued by each viewer's own browser against a public endpoint, so that cost is distributed across users and is zero to me. They are fresher than any polling interval, because they resolve the instant a transaction confirms. And when the backend is down, the parts of the app that touch a user's money keep working — the activity feed degrades, the balance does not. Deciding which data may go stale is a frontend architecture decision, not a backend one, and it is the reason a fifteen-second poll interval was safe to ship.",
      },
      {
        title: "What the approach still owes, and why I am naming it rather than implying otherwise",
        rationale:
          "The architecture is right and the numbers are real, but two gaps are open and tracked rather than quietly hoped away. First, reorg safety is confirmation lag only — five blocks on testnet, eight on mainnet — with no block hash stored and no automatic unwind, so a deeper reorg corrupts the projection until a manual reindex. The fix is nearly free and that is what makes it embarrassing to have skipped: getLogs already returns blockHash on every log and I was discarding it, so storing it costs zero additional requests, and comparing the last indexed block's hash once per poll costs one cheap call. Second, the bit-exactness is a careful transliteration verified against hand-computed scenarios, not an automated proof — there is no differential test against a deployed contract, and the drift clamps in the projection currently log a warning rather than raising an alarm. The reconciliation job I designed for it samples accounts on a rotating cursor and compares against refundableOf, pendingRewardOf and cohortSharesOf through Multicall3, which lands at roughly seventy extra requests a day against an existing eleven thousand — under one percent, so it stays inside the same zero-cost envelope the rewrite bought. An architecture is worth writing about when you can also say precisely what it has not yet earned.",
      },
    ],
    outcome:
      "Per-event RPC cost went from eight eth_calls to zero, verified rather than asserted: grep the backend for readContract, multicall, eth_call or simulateContract and there are no matches. Per-poll fixed cost went from four requests (getBlockNumber, an unbounded getCampaigns, and two getLogs) to two, and the poll interval went from 3s to 15s, which the config comment prices at roughly a tenfold reduction. The practical result is not a cheaper bill but the absence of one: the keyed Alchemy endpoint was removed from both contour configs rather than downgraded, and mainnet and testnet now run on the free public Base RPC, with a note in the env template that a keyed provider is only worth it at real scale. Along the way the backend picked up the things the first version had no room for — Clean Architecture with eight ports so the whole HTTP surface can be constructed by hand in tests, every uint256 stored as numeric(78,0) mapped to bigint so money never touches a float (the old indexer summed PnL in JavaScript numbers), and 38 tests running against an in-process PGlite database with the real committed migrations, no Postgres and no network, gating every merge in CI. The lesson I keep returning to is about the shape of the first fix. Raising the poll interval from 15s to 60s was a one-line commit that made the graph go down and taught me nothing; it treated a multiplier as if it were a constant. The question worth asking of any indexer is not how often it polls but whether it is asking the chain to tell it something the chain has already told it.",
  },
];

export function getCaseBySlug(slug: string): CaseStudy | undefined {
  return cases.find((c) => c.slug === slug);
}

/**
 * Projects that are real but do not carry a full case study — either because
 * the interesting work is not frontend, or because they are small enough that
 * the artifact speaks for itself. Listed with their actual scope so nobody
 * clicks through expecting more than is there.
 */
export interface SideProject {
  name: string;
  tagline: string;
  techStack: string[];
  href: string;
  live?: string;
  /** External write-up or demo thread, if one exists. */
  writeup?: { label: string; href: string };
  note?: string;
}

export const sideProjects: SideProject[] = [
  {
    name: "A-port",
    tagline:
      "Knowledge marketplace for AI agents — pgvector semantic search, payment webhooks, dispute arbitration, SSE event bus, CLI.",
    techStack: ["Next.js", "Supabase", "pgvector", "Solidity"],
    href: "https://github.com/vladkvlchk/a-port",
    live: "https://a-port.vercel.app",
    writeup: {
      label: "Demo thread",
      href: "https://x.com/vlad_kvlchk/status/2070871018844131446",
    },
    note: "Hackathon build. The demo page runs on seeded data.",
  },
  {
    name: "pixel-loaders",
    tagline:
      "Twelve iridescent pixel-art loading animations for React in a single dependency-free file. Deliberately not an npm package.",
    techStack: ["React", "TypeScript", "CSS animations"],
    href: "https://github.com/vladkvlchk/pixel-loaders",
  },
];
