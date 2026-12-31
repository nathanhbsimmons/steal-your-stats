# Show guestbook: design

Status: awaiting owner approval. "Owner" is the person who runs the site.
Items marked **(call)** were proposed by the designer, not requested by the owner.

## Why

The site has deep stats and playback but feels isolating, and the owner believes that holds back traction. The guestbook lets a visitor feel other Heads around them, without turning the site into a social network. It serves strangers first, then friends.

This is project 1 of 3. The daily mystery tape and the birthday / nearest-show finder follow, each with its own design.

## Goals

- Any visitor can mark a show "I was there" or "I'm listening" in one tap.
- They can add a name, a town and one line.
- The home page shows recent signatures from across all shows, so the site feels inhabited while most show pages are still empty.
- A signer can send a friend a link to their signature.

## Non-goals

Accounts, profiles, followers, replies, likes, star ratings, live presence, location detection, proof of attendance, an admin dashboard, a browse-everything guestbook page.

## Anti-goals

- Written text from a visitor appearing publicly before the owner approves it.
- Pages that advertise their emptiness ("0 people were here").
- Invented signatures. Early entries must come from real people.

## What people see

### Show page (desktop and phone)

The guestbook sits below the setlist and recording sections and above the desktop "Provenance" note. On phones it is the last section. The page head also gets a small "Sign the guestbook" link that jumps to it **(call)**.

    GUESTBOOK
    [ I was there ]    [ I'm listening ]
    3 were there · 11 have listened
    ------------------------------------
    * THERE      Dave, Richmond VA
      "Drove down in a VW with no second gear."
    o LISTENING  Mo, Leeds UK
      "Found this one by accident. Staying."

- A tap is counted at once. The button shows as pressed; tapping again takes the stamp back. If the stamp has words, it asks first, because the words and any shared link go with it **(call)**.
- One browser can hold both stamps on a show, but only one of each. Each stamp has its own optional words.
- After a tap, a short form opens in place: name (40 characters), town (60), note (140). All are optional, but at least one is needed to submit. Closing the form keeps the stamp, and an "Add a few words" link stays beside it so the signer can write later **(call)**.
- After submitting: "Thanks. Your words go up once they've been read." The signer sees their own entry marked "waiting for review". Submitted words can't be edited; taking back the stamp and signing again starts over.
- Approved entries show newest first, 10 at a time, with a "Show more" button. Missing name shows as "A Head"; missing town or note is simply left out.
- A zero count is left out. With no stamps at all, the section reads "Nobody's signed this one yet. Be the first."
- Stamps are taken on trust. "Listening" does not require pressing play, and the count is all-time.
- The site has one page per date, so a date with two shows shares one guestbook.

### Home page (desktop and phone)

"From the Guestbook" lists the 5 newest approved entries that have a note. Each shows the stamp, name, town, note, show date and venue, and links to the show. On desktop it goes in the right column under "Also On This Day"; on phones, after "Also on this day".

Until 3 such entries exist, the space instead asks about the featured show: "Were you at Barton Hall on 5/8/77? Sign the guestbook." **(call)**

### Sharing

After stamping, the signer gets a "Share" button. It opens the device's share sheet, or copies the link if there isn't one.

The link opens a small page for that signature with a preview image: stamp, show date, venue, and a button to the show. Name, town and note appear only once approved; until then, or if rejected, it reads "A Head was there" or "A Head is listening". The page is kept out of search engines. A withdrawn or unknown signature gives the normal not-found page.

### Approval by email

Each written entry sends the owner an email with the show, stamp, name, town and note, and one "Review" link.

The link opens a page with **Approve** and **Reject** buttons. The link itself changes nothing, because mail scanners open links automatically and could otherwise approve entries.

- **Approve** makes the words public.
- **Reject** permanently deletes the words. The stamp still counts. The signer isn't told; they see a plain stamp again and may write another entry, within the rate limit **(call)**.
- The link does not expire. Opening it for an approved entry offers **Remove**, which does the same as Reject, so the owner can later honour a removal request.
- Each email also lists other entries still waiting, with their links. If an email fails to send, the entry stays saved and appears in the next one.

## Rules

- **Abuse:** reuse the feedback form's protections: hidden trap field, minimum fill time on the written form, and per-address rate limits. Limits **(call)**: 30 stamps and 5 written entries per address per 10 minutes. Counts can be gamed by a determined person; that is accepted.
- **Privacy:** store only the stamp, the optional words, times, and a random ID kept in the visitor's browser. Never store network addresses. That ID is never sent to other visitors. The form says approved words are public.
- **Text only:** no links, markup or images are rendered. Notes are one line; line breaks become spaces.
- **Valid shows only:** a stamp is accepted only for a date the site has a show for.
- **Freshness:** show pages are cached for a day, so guestbook content loads separately. Approved entries appear within about a minute.
- **Failure:** if storage is down or not configured, the guestbook and home strip are hidden and everything else works. If a tap or submission fails, the button returns to its previous state, anything typed is kept, and a plain message says to try again.
- **Accessibility:** WCAG AA: buttons announce pressed state, results are announced, focus moves into the form when it opens and back to the button when it closes. Stamps differ by word and shape, not only colour.
- **Look:** existing tokens and fonts; the two marks read as ink stamps.

## Approaches considered

| Approach | Tradeoff |
|---|---|
| A. Taps only | No moderation, but no human voice |
| **B. Tap plus one approved line** | Real stories without public spam; the owner reviews each |
| C. Open comments with replies | Liveliest, but constant policing |

**The owner picked B**, and confirmed approving by email is fine.

## How it gets made

- **Storage (call):** a hosted Postgres database reached by one connection-string setting, so it works on whichever host runs the site. The repo has no database today. Local disk is unsuitable because it may not survive a deploy.
- **Email:** the Resend setup and addresses already used by the feedback form.
- **Review links (call):** signed with a new secret setting, so they can't be guessed.
- **Phone view:** the phone shell is a separate implementation, so the guestbook must be mounted in both it and the desktop pages, as the feedback form is. Only the visible one should load data. The signature page and the review page need phone versions too: phones hide normal page content, so a new page appears empty unless the phone shell knows about it.

The owner must create the database and add the two settings before launch. Development can proceed without them.

## Left to the builder

Table layout, routes, database client, component structure, exact styling, the wording of small messages, and test structure. Behaviour above needs automated tests, especially: unapproved text never leaves the server except to its author, opening a review link changes nothing, and duplicate stamps are not counted.

## Success

Within a month of launch, real strangers have left approved notes on shows, and the home strip has moved past its fallback without the owner writing the entries. **(call)**
