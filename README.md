# HAIBA BRAND website

Files: `server.js` (backend), `package.json`, `public/index.html` (store), `public/admin.html` (owner dashboard).

## 1. Run it on a computer
1. Install Node.js 22.13 or newer from nodejs.org. No other packages are needed.
2. Unzip, then open a terminal in the `haiba-website` folder.
3. Start it with your own password (10+ characters):
   - Windows PowerShell: `$env:ADMIN_PASSWORD="your-long-password"; node server.js`
   - Mac or Linux: `ADMIN_PASSWORD='your-long-password' node server.js`
4. Store: http://localhost:3000  Dashboard: http://localhost:3000/admin

A "SQLite is experimental" warning on Node 22 is expected. Your data is saved in the `data` folder.

## 2. Dashboard
Open `/admin` and enter your password (there is no username). To change it, restart with a new ADMIN_PASSWORD.

**First product:** High Waist Trousers starts **hidden**, with example price, stock, sizes and colors.
Tap **Edit**, enter the real values, tick **Show in store**, tap **Save product**.

**New product:** fill in the form and tap **Save product**. Colors can be: ivory, black, char, sand, navy.
Collections can be: shirts, formal, casual, outfits, new, best.

**Product photos:** choose **Photos**, wait for the photo count, then tap **Save product**.
The first photo is the main one. **Remove photos** clears them all.

**Homepage photo:** under Settings, choose **Homepage photo**, then **Save settings**.

## 3. Orders
1. The customer taps the WhatsApp button. The order is saved and WhatsApp opens with the details and an order number.
2. The customer must press Send. Payment and confirmation happen with you on WhatsApp.
3. In the dashboard the order shows as "Sent to website, not confirmed".
4. Match the number, then choose **Confirmed on WhatsApp** (stock goes down). **Cancelled** returns it.

The dashboard does not read your WhatsApp. Reload the page to see new orders.

## 4. Put it online
You need: Node 22.13+, HTTPS, a permanent disk, and only one running copy.

Variables: `ADMIN_PASSWORD` (required), `DATA_DIR` (folder on the permanent disk), `TRUST_PROXY=1`
(when behind a host's proxy or Caddy), `PORT` (optional).

**Managed Node host:** upload this folder (usually through a private GitHub repository), create a web
service with start command `npm start`, attach a persistent disk, set the variables, connect your domain.
Without a persistent disk you will **lose products, orders and photos**.

**Ubuntu server:** install Node, copy the folder to `/opt/haiba`, create `/etc/systemd/system/haiba.service`:

    [Service]
    WorkingDirectory=/opt/haiba
    Environment="ADMIN_PASSWORD=" DATA_DIR=/var/lib/haiba TRUST_PROXY=1
    ExecStart=/usr/bin/env node server.js
    Restart=always
    [Install]
    WantedBy=multi-user.target

Type your password after `ADMIN_PASSWORD=`, then run
`sudo chmod 600 /etc/systemd/system/haiba.service` and `sudo systemctl enable --now haiba`.
Install Caddy for HTTPS, put this in `/etc/caddy/Caddyfile`, and run `sudo systemctl reload caddy`:

    yourdomain.com {
        reverse_proxy localhost:3000
    }

Allow only SSH, 80 and 443 through the firewall.

**Back up** the whole data folder regularly.

## 5. Check before launch
- WhatsApp 249968017315, haibabrand25@gmail.com, Instagram and TikTok haiba_ttd.
  Change the number and delivery fees in the dashboard; email and social links are in `CFG` inside `public/index.html`.
- The About text and policies are draft wording. Replace them with your real terms.

## Not included yet
Discounts (leave `discount` at 0), editing page text or social links in the dashboard, stock per size,
detailed sales reports, spam protection on orders, and fashion photography (add your own).
The dashboard is in English.
