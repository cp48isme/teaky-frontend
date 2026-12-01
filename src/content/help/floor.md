Draft for Clayton's edit — 25 November 2026

# On the production floor

For the person at a press, a cutter or the bench, and for whoever runs the Batches screen. Every word in bold is a word on the screen.

## Signing in

1. Open the link the shop gave you. You see the **Sign in** card, with "Your ordering portal and orders" under the heading.
2. Type your **Email** and **Password** and press **Sign in**. If you have forgotten it, press **Forgot your password?** under the password box.
3. Staff land on **Batches**. (A buyer lands on their ordering page, not here.)
4. The dark bar across the top carries the shop's own mark with **Powered by Teaky** beside it, or Teaky's mark alone. Pressing the mark takes you to the Dashboard.
5. The brown column on the left is the floor's menu: **All Channel Orders**, **Batches**, **Held**, **Stocked goods**, **Products**, **Floor**, **Settings**, and at the bottom **Account · sign out**.
6. If your sign-in is read-only, the menu shows only **All Channel Orders**, **Batches** and **Held**, with the note **Read-only view**, and no button acts.

## Your account menu and dark mode

1. Press the round button with your initials at the top right. The menu names you and shows your email.
2. **Account** opens your account page: **Current password**, **New password**, **New password, again**, **Change password**; your **Sessions**; **Sign out** and **Sign out everywhere**. **Back** returns you here.
3. Under **Theme**, press **System**, **Light** or **Dark**. The floor's screens follow your choice; **System** follows the device's own setting.
4. **Settings** opens the shop's settings. **Sign out** ends your session at once.

## Batches

*The page opens with: "The press schedule: pooled lines grouped by stock into runs of 24. For whoever decides what prints next."*

1. Press **Batches**. The line beside the heading reads, for example, "3 open · 1 full and ready · next number 12".
2. **Cards** or **List** at the right switches the view. The shop's default is set under Settings; your choice here is remembered in this browser.
3. **Show** picks **Open**, **Pushed out**, **Done** or **All**. **Search** matches "PO, product, any field".
4. If any batch carries tags, a **Tags** row shows them. Press a tag once to keep only those batches, twice to hide them, a third time to clear.
5. Each card shows **Batch** (its number), **Stock**, **Positions** (for example "18 / 24 · 6 empty positions if pushed out now", or "full"), **Orders**, **Oldest line**, **Ticket code** and **Bills to**. Under **Open** the first card is labelled **Next to push**; under **Done** a card reads **Done** and "Marked done 30 Nov by …" in place of its oldest line.
6. The strip of 24 boxes on the card is the batch: green boxes are filled, orange boxes could be filled now, dashed boxes stay empty.
7. **Fill advice** appears when waiting orders of the same stock could fill the empty positions: "Fill advice — 2 of the 6 empty positions can be filled now, by orders already received", with each order listed. Otherwise: "No waiting order of this stock fits the empty positions; they stay empty unless one arrives."
8. The first card carries a note: "Pushing out writes the art files and the job ticket, creates the Docket order … and records its number on the batch. You confirm on the next screen; nothing moves until then."
9. Pressing anywhere on a card, its batch number, or a row of the list opens the batch page — "One batch in full: its lines, what goes with it, its actions, its proposals, its record." **Move orders…** is on the card but not built yet.
10. In the **List** view the columns are **Batch**, **Ticket code**, **Stock**, **Positions**, **Orders · lines**, **Oldest line**, **Bills to**, **Tags**, **State**. Press a column heading to sort. Press a row to open the batch. **State** reads "open", "full", "releasing", "released", "pushed out · Docket …", "marked done · date" or "cancelled".
11. An empty list says "No batches to show." or, after a search, "No results for …".
12. At the foot of the page, **Pushed out** lists every pushed-out batch with its Docket number, and "Every push-out has a Docket number or a written reason. None are missing." Before the first one: "None yet."

## Pushing a batch out

*The page opens with: "The one confirmed decision that sends a batch to the press and to DocketManager."*

1. On a full batch press **Push out 12 →** (the batch number). On a batch with empty positions the button reads **Push out with 6 empty positions…**.
2. The screen is headed **Push out 12 — confirm**. Check **Batch**, **Stock**, **Positions**, **Sheets per run**, **Empty positions**, **Orders · lines** and **Docket send** ("Docket send is ON for this shop — …" or "Docket send is OFF for this shop: confirming records this push-out on the batch; nothing is sent to DocketManager.").
3. **What goes with it** is the batch page's block: the job ticket with its button (**Open the ticket** or **Generate and open the ticket**), the imposed sheet, and how many lines have art.
4. The block **Docket order for batch 12** (or **Docket order for batch 12 — recorded only, send is OFF** when send is off) shows "Named … in Docket (item …)", the POs and cards, and **Show the Docket XML** for the order text itself. Until the text has appeared the note reads "The button stays off until the Docket order above has rendered."
5. Press **Push out 12**; beneath it, what pressing does: "Sends the Docket order and records its number on the batch" or "Records this push-out on the batch; nothing is sent". "Nothing moves until you press the button." **Not now** returns to the batch.
6. On success: "Pushed out. Docket order 85954 recorded on batch 12." If Docket's answer could not be read: "Sent, but DocketManager's answer needs a person: …". If nothing was sent: "Not sent: …".
7. A batch already in Docket says "Already in DocketManager as order #…; it will not be sent again." and cannot be confirmed.
8. **← Batches** at the top right goes back.

## A half batch

1. A batch with 12 or fewer filled positions offers **Half batch (12 at 125 sheets)…**. Its hint reads "A half batch holds 12 positions and runs 125 sheets; every order still gets its 250 cards".
2. Press it; the batch is marked half and the push-out screen opens with **Positions** marked as a half batch.
3. If it is refused, the reason shows on the card: "Refused: …".

## Marking a batch done by hand

1. Press **Mark done…** on the card. Its hint reads "Skip the remaining route steps and mark this batch done; two steps, with a reason".
2. In **Mark Batch 12 done**, type the **Reason (kept with the batch)** — at least three characters — and press **Next…**. **Cancel** closes it.
3. Read the warning: "Marking Batch 12 done skips every remaining route step by a person, with this reason kept. Nothing is printed by it."
4. Press **Yes, mark Batch 12 done**, or **Not now**.
5. The notice reads "Batch 12 marked done; 3 remaining steps skipped." and the list returns to **Open**. The batch now sits under **Done**; its page reads "Marked done 30 Nov by you; nothing more to do" in place of the buttons.

## Proposals: asking for an action instead of doing it

1. Press **Proposals** in the floor's menu (its badge counts what waits). The page opens with: "Asking before doing: an action with a reason, applied when a person approves it." **Batches** shows one line, "N proposals waiting →", that comes here; a batch's own proposals stay on its page.
2. In **Propose an action**, choose **For** (a batch) and **Action**: **Push a short run (half batch)** or **Mark done (skip the remaining steps)**. On the Held page an order's actions are **Push this order alone** (with **Because**: rush, stock, finishing, other), **Void this order** and **Mark done (skip the remaining steps)**.
3. Type the reason ("Why — in your words; the ledger keeps them (required)") and "anything else (optional)". Press **Propose**. For mark done the button is **Propose mark done…**, then **Yes, propose mark done**.
4. "Nothing happens on propose. A person approves it; a short run still goes through the push-out confirmation." The notice names where the decision is made: "Approve or decline it below" on the Proposals page, or "on the Proposals page" from a batch page.
5. Each open proposal is a card: **Proposed by** whom and how long ago, the **Reason**, and the facts (**Target**, **Channel**, **Customer**, **Lines · cards**, **Positions** or **Stock**, **Open holds**, **Units**, **Facts as of**). Its pill reads "proposed — waiting for a decision".
6. To decide, type "a note on the decision (optional)" and press **Approve and apply**; for a short run, **Approve (then confirm the push-out)**; for mark done, **Approve…** and then, in the **Mark … done?** box, **Yes, mark … done — skip the remaining steps** or **Not now**. **Decline** declines someone else's; your own shows **Withdraw**.
7. Decided cards read "approved and applied", "declined", "withdrawn by the proposer" or "approved, but the action refused".
8. The **Action** and **For** filters narrow the list. **Show N decided** shows what has been decided; **Hide decided** hides it again.

## Held

*The page opens with: "Lines that cannot move yet, grouped by who clears them."*

1. Press **Held**. The line beside the heading counts "held · waiting for a fact (clear themselves) · waiting on you · waiting on a rule".
2. **Waiting for a fact** — "Nobody decides these. They clear the moment the thing arrives; the age is the only thing to watch." The rows are **Proof not approved** ("Clears on approval"; **nudge** opens the order), **No art file yet** ("Clears itself"; press **fetch now** to pull the art again) and **Waiting for its batch** ("Clears when the batch forms"). Each row says **Waiting on: the buyer** or **Waiting on: the channel**. Empty: "Nothing is waiting for a fact."
3. **Needs a decision** — "The facts are known; the shop has to choose. Answer once, or tick "always" and it never asks again." Empty: "Nothing needs a decision."
4. **Stock unknown**: "This product has never been through a batch, so its stock is not in the library. Here is what the evidence says — pick one, or type another. Your answer is remembered for this product." The table has **Evidence**, **What it says** and **Stock**, or "No evidence yet for this product: nothing of the customer's, no matching description, no Docket code." Press a stock button (the first reads, for example, **80# — answer and place it**), or type **another stock** and press **Use it**. "One press: the stock is written to the library as your assertion (with these evidence rows attached), the hold closes, and the line is placed. Next time this product arrives there is no hold."
5. **Mixed stock**: press **Split by stock** (this order only) or **Keep whole, wait for a 2-stock answer**. Tick **Always split mixed-stock orders (shop setting)** to make it the shop's rule.
6. **Over capacity**: press **Own batch + the remainder into the open one** or **Leave held**. Tick **Always split oversize orders (shop setting)** to make it the shop's rule.
7. **Held by a person** shows the note written at the station; it is "Cleared by hand".
8. After an answer the notice reads, for example, "PO 5118824933: stock 80# written to the library as your assertion; the hold is closed." or "…: split once — its lines are placed; the shop rule is unchanged."
9. The foot of the page: "A hold is never silent: each one says who it waits on and how old it is, and anything older than 2 days shows on the staff notices. Answers write back — the library, the shop setting, or the decision on the order — so the same question is not asked twice."
10. An order's **Propose…** link opens the Proposals page with the form filled in for that order (push it alone, void it, or mark it done).

## The station page (Floor)

*The page opens with: "This device's station: scan each batch ticket when it arrives and when it leaves." and the line "This screen is for the device at a station. Choose the station and your initials once; then scan each batch ticket when it arrives and when it leaves."*

1. Press **Floor**. The first time on a device, choose the station (Prepress, Press 1, Press 2, Cutter, Folder, Bench 1, Shipping) and type **Your name or initials (on every scan)**. Press **Remember on this device**. "Chosen once; the browser remembers it. Nothing else to type at the station." The page is built for a phone: the buttons are large, and the station and your initials are kept across a lock.
2. In the dark panel, on a phone press **Scan with the camera** and point it at the ticket's barcode; with a scanner, scan the ticket; or type the **Ticket code** and press **Look up**. Without a camera the page says "No camera on this device. Use the scanner or type the ticket code below." Until a scan: "Scan a ticket to see the batch's route and the next expected scan." The **Last scan** block shows the batch and what happened, large enough to read at arm's length.
3. The batch appears: its number, its stock, how many steps, "Docket …" or "no Docket number yet", and "HELD" if it is held. The route is a row of steps: the step you are at reads "— here", a finished step has a tick, a skipped step reads "(skipped)".
4. Press **Arrived at Press 1** when the batch reaches you. Press **Done — to Cutter** (naming the next step; "Done — route finished" on the last) when it leaves. Only the expected button is active.
5. The notice reads "Batch 12 arrived at Press 1 — D., Press 1." or "Batch 12 done with Press 1 — next Cutter."
6. A scan out of turn is refused in red, in the server's words. When the route is finished: "The route is finished — nothing is expected."
7. **A problem? Hold this batch**: type "What is wrong (shows on Held with your name and the step)" and press **Hold batch 12**. The notice: "Batch 12 held at Press 1 — it shows on Held with your name and the step."
8. **Last scans at Press 1** lists the last six scans at this station ("none yet" before the first). To change station or name press **Station: Press 1 · you: D. — change**.
9. An unknown code says "No batch answers to "…" in this shop."
10. The menu's footnote: "The job ticket's barcode is the ticket code. The floor touches only Teaky; Docket keeps the record."

## Stocked goods

*The page opens with: "The pick list: catalogue items picked from the shelf and shipped, never printed."*

1. Press **Stocked goods**. The heading line: "N to pick · N picked. Pick and pack from the shelf; never a press run. Marking a PO picked writes its shipping row."
2. Each card is **PO …** with the customer, "received … ago", its lines (product · name · quantity × pack size) and a pill reading "to pick" or "picked · date". A mixed PO carries "mixed PO · ships separately".
3. Press **Mark picked…**. The box **Mark PO … picked** says "N lines for the customer. Confirming writes one shipping row for this PO — its own ship-to, this unit's token — and records who marked it and when. Nothing is printed by it."
4. Press **Yes, mark PO … picked** or **Not now**. The notice: "PO … marked picked; its shipping row is written (1 row)."
5. The card then offers **Shipping row · filename** to download the row. Before that: "Shipping row: written when marked picked."
6. Empty: "No stocked goods waiting."
7. If the shop's shipping defaults are not set, **Mark picked…** is refused with "Set the shipping defaults on Products →"; the link opens the **Shipping defaults** block at the foot of **Products**.

## All Channel Orders, and where an order went

*The page opens with: "Every line from every channel, the moment it arrives. For anyone asking what has come in and what it waits on."*

1. Press **All Channel Orders**: every line from every channel. "Lines arrive as orders are placed. Nothing here is a weekly pull."
2. Filter by **Channel** (All, Taylor, PageDNA, RGI portal, Email), **Lane** (All, Press run, Stocked goods), **Show** (Waiting and held, In an open batch, Pushed out, Everything) and **Search**.
3. The tiles count **Waiting for a batch**, **In open batches**, **Held** and **Order → received**.
4. The columns are **Received**, **Age**, **Channel**, **Lane**, **Order**, **Customer**, **Line**, **Product**, **Qty × pack**, **Positions**, **Stock**, **Status**, **Batch**. Press a heading to sort. **Status** reads "Waiting for a batch", "Waiting · batch 12 at 18/24", "Placed", "Held · proof", "Held · art: …", "Stocked goods · pick and pack" or "Pushed out · Docket …". A held row is tinted red; a stock of "unknown" is red.
5. Under an order number press **+ tag** to add a tag (**Pick a tag…** from the shop's list, or type a **New tag** and press **Add**, then **Done**); press **×** on a tag to remove it. In the **Tags** row above the table, press a tag once ("only …") to keep only those lines, twice ("no …") to hide them; **clear** resets.
6. Press the order number to open **Where did … go** — "Where one order went: its units, their scans, the pushes to Docket, and what it still waits on." — **Waiting on** (or **Shipped**, or **Nothing to wait on**), **Last scan**, **Bills to**, **Tags**, **Order number**; then **Units** (**Unit**, **Kind**, **State**, **Where**, **Since**, **Ticket code**, **Docket**, **Bills to**, **Holds**), **Scans** (**When**, **Unit**, **Scan**, **Step**, **By**, **Station**; "No scan yet." before the first), **Lines** (**Line**, **Product**, **Qty × pack**, **Cards**, **Ticket code**, **In unit**, **Art**) and **Pushes to Docket**. **← All Channel Orders** goes back.
7. The foot of the page: "Every row is a line, whatever channel it came from. A line's positions are qty × pack ÷ 250. "Waiting" means its batch is open and not yet full; age counts from when the customer placed the order, not from when we received it."

## Products: the stock rulings

*The page opens with: "The product library and its stock rulings, with who ruled what."*

1. Press **Products**: "N products · N without a stock · N ruled by a person".
2. **Search** by "product name, code or stock"; filter **Where it came from:** all, a person, the product table, the batches that ran, a Docket item.
3. Each row is the product (its name, its code beneath) and one **Stock** dropdown: "unknown — choose a stock", the shop's stocks, or "not batched". Choosing one writes your ruling: "…: stock 80# — recorded against the product as your ruling; the previous row is kept as history." or "…: not batched — recorded against the product; the previous row is kept as history."
4. **Details** opens **Where it came from**, **Asserted**, **Confirmed by later evidence**, **Used by a batch** and the history (**When**, **Stock**, **By · evidence shown at the time**). **Hide** closes it. Empty search: "No products match."
5. The foot of the page: "Choosing a stock records your ruling against the product; nothing is thrown away — the previous row stays as history behind Details. "not batched" keeps the product on the hotel path."
6. At the foot of the page, **Shipping defaults** (the UPS account, billing option and service the stocked-goods shipping rows carry); **Save** answers "Shipping defaults saved — the next Mark picked writes its row with them." Until they are set the block reads "Not set: …".

## Settings for the floor

*The tab opens with: "How the floor behaves: how Batches opens, where the bridge writes files, which customers get which tags."*

1. Press **Settings** in the floor's menu, then the **Floor** tab.
2. **Batches opens as** — **Cards** or **List**. "The shop's default; a browser's own toggle on Batches overrides it there."
3. **Bridge writes batch files to the job-tickets folder** — **Off** or **On**. "Off (the default): the bridge on the shop's PC is offered no batch files and writes nothing; it only keeps the Taylor session. Switching it on is a deliberate step taken together with the shop, and every change is recorded with who made it."
4. **Tags by customer** — "Every new order of the customer gets these tags, on the channel named or on every channel. A tag set by hand stays; a rule only adds." Press **Add rule**; fill **Customer, as the channel names it**, the channel (**Every channel**, taylor, inspire, pagedna) and **Tags, comma-separated**; press **Save rules**. **Remove** drops a rule. "Every rule needs a customer and at least one tag."

## If you see "You don't have the floor role on this shop."

Your sign-in has no floor role on this shop. Ask the shop admin; nothing on these screens loads until it is granted.
