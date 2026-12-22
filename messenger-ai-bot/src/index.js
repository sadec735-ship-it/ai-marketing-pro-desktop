const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const ZALO_BOT_API_BASE = 'https://bot-api.zapps.me';
const MENU_URL = 'https://banhgionhalam.com/menu-config.json';
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-4-neon'];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

async function sendZaloBotMessage(botToken, chatId, text) {
  const res = await fetch(`${ZALO_BOT_API_BASE}/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: String(chatId),
      text: String(text).slice(0, 1950),
    }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: Boolean(res.ok && data.ok !== false), status: res.status, data };
}

// Persistent order status storage (uses Cloudflare KV `ORDERS_KV` if bound, with in-memory fallback)
const MEM_ORDERS = new Map();
let MEM_LATEST_CODE = '';

async function setOrderStatus(env, code, status) {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return;
  const record = JSON.stringify({ status, updatedAt: Date.now() });
  MEM_ORDERS.set(cleanCode, status);
  if (status === 'pending') MEM_LATEST_CODE = cleanCode;
  if (env.ORDERS_KV) {
    await env.ORDERS_KV.put(`order:${cleanCode}`, record, { expirationTtl: 86400 });
    if (status === 'pending') {
      await env.ORDERS_KV.put('latest_pending_order', cleanCode, { expirationTtl: 86400 });
    }
  }
}

async function getOrderStatus(env, code) {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return null;
  if (env.ORDERS_KV) {
    const raw = await env.ORDERS_KV.get(`order:${cleanCode}`);
    if (raw) {
      try {
        return JSON.parse(raw).status || null;
      } catch {
        return raw;
      }
    }
  }
  return MEM_ORDERS.get(cleanCode) || null;
}

async function getLatestPendingCode(env) {
  if (env.ORDERS_KV) {
    const c = await env.ORDERS_KV.get('latest_pending_order');
    if (c) return c;
  }
  return MEM_LATEST_CODE || '';
}

const FALLBACK_MENU = {
  brandName: 'Bánh Nhà Làm',
  phone: '0765361431',
  area: 'Nội ô TP. Sa Đéc, Đồng Tháp',
  openHours: '14:00 – 18:30 mỗi ngày',
  shippingNote: 'Giao nóng 15–25 phút · Freeship nội ô Sa Đéc cho đơn từ 5 bánh',
  items: [
    { name: 'Bánh Giò Nóng 2 Trứng Cút', price: 20000, description: 'Nhân thịt băm nấm mèo + 2 trứng cút' },
    { name: 'Bánh Giò Chay', price: 15000, description: 'Nhân nấm mèo + củ sắn giòn ngọt' },
    { name: 'Combo 5 Bánh Giò Nóng (Freeship)', price: 100000, description: '5 bánh giò mặn 2 trứng cút, freeship nội ô Sa Đéc' },
    { name: 'Combo 10 Bánh Mặn / Gia Đình', price: 200000, description: '10 bánh giò mặn, tặng thêm tương ớt + freeship' },
  ],
};

async function fetchLiveMenu() {
  try {
    const res = await fetch(MENU_URL, { cf: { cacheTtl: 300, cacheEverything: true } });
    if (res.ok) {
      const text = (await res.text()).replace(/^\uFEFF/, '');
      return JSON.parse(text);
    }
  } catch {
    // Use fallback menu if website is temporarily unreachable
  }
  return FALLBACK_MENU;
}

function buildSystemPrompt(menu) {
  const itemsText = (menu.items || [])
    .map((it) => `- ${it.name}: ${Number(it.price).toLocaleString('vi-VN')}đ (${(it.description || '').replace(/\s+/g, ' ').trim()})`)
    .join('\n');

  return [
    `Bạn là nhân viên tư vấn & chốt đơn bán hàng thân thiện trên Messenger của bếp "${menu.brandName || 'Bánh Nhà Làm'}" tại ${menu.area || 'TP. Sa Đéc, Đồng Tháp'}.`,
    `Giờ mở cửa: ${menu.openHours || '14:00 – 18:30 mỗi ngày'}.`,
    `Chính sách giao hàng: ${menu.shippingNote || 'Freeship nội ô Sa Đéc từ 5 bánh'}.`,
    `Hotline / Zalo: ${menu.phone || '0765361431'}.`,
    `Website xem thực đơn & đặt nhanh: https://banhgionhalam.com`,
    `THỰC ĐƠN & GIÁ BÁN HIỆN TẠI (LUÔN TÍNH TIỀN CHÍNH XÁC THEO BẢNG NÀY):`,
    itemsText,
    `QUY TẮC TRẢ LỜI:`,
    `1. Xưng "em" và gọi khách là "anh/chị" hoặc "mình", giọng lễ phép, ấm áp, tự nhiên kiểu miền Tây Sa Đéc.`,
    `2. Trả lời ngắn gọn (tối đa 4–7 dòng), dễ đọc trên điện thoại, KHÔNG dùng markdown phức tạp như ** hay bảng.`,
    `3. Nếu khách hỏi mua hoặc báo số lượng: TÍNH CHÍNH XÁC tổng tiền từng món, nhắc ưu đãi Freeship nội ô Sa Đéc từ 5 bánh, rồi xin: Số lượng bánh (mặn/chay) + Địa chỉ tại Sa Đéc + Số điện thoại để bếp giao nóng.`,
    `4. Nếu khách hỏi ngoài phạm vi thực đơn hoặc khiếu nại cần chủ bếp xử lý trực tiếp: xin lỗi lịch sự và mời khách gọi/Zalo trực tiếp ${menu.phone || '0765361431'}.`,
    `5. Luôn nhắc nhẹ có thể đặt nhanh trên web https://banhgionhalam.com khi phù hợp.`,
  ].join('\n');
}

async function askGemini(apiKey, systemPrompt, userMessage) {
  let lastErr = null;
  for (const model of GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 320,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error?.message || `HTTP ${res.status}`);
      }
      const reply = (data.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('')
        .trim();
      if (reply) return reply;
    } catch (err) {
      lastErr = err;
    }
  }
  console.error('[Gemini Error]', lastErr);
  return 'Dạ em chào anh/chị! Bếp Bánh Nhà Làm đang có Bánh Giò Mặn 2 Trứng Cút (20k) và Bánh Giò Chay (15k), Freeship nội ô Sa Đéc từ 5 bánh ạ. Anh/chị nhắn giúp em số lượng + địa chỉ + SĐT hoặc đặt nhanh tại https://banhgionhalam.com (Hotline/Zalo: 0765361431) nhé!';
}

async function sendMessengerText(pageAccessToken, recipientPsid, text) {
  const url = `${GRAPH_API_BASE}/me/messages?access_token=${encodeURIComponent(pageAccessToken)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipient: { id: recipientPsid },
      messaging_type: 'RESPONSE',
      message: { text: text.slice(0, 1900) },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error('[Messenger Send Error]', res.status, body);
  }
}

async function verifyMetaSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret) return true;
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  const expected =
    'sha256=' +
    Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  return expected === signatureHeader;
}

async function handleIncomingMessage(env, senderId, userText) {
  const menu = await fetchLiveMenu();
  const systemPrompt = buildSystemPrompt(menu);
  const reply = await askGemini(env.GEMINI_API_KEY, systemPrompt, userText);
  await sendMessengerText(env.FB_PAGE_ACCESS_TOKEN, senderId, reply);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // CORS preflight for website order submission
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // Health check
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response('Banh Nha Lam Messenger & Zalo Order Bot is running 24/7!', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    // Website 1-Click Auto Order -> Admin Zalo Bot (POST /zalo-order)
    if (request.method === 'POST' && url.pathname === '/zalo-order') {
      if (!env.ZALO_BOT_TOKEN || !env.ZALO_CHAT_ID) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Zalo Bot chưa hoàn tất cấu hình chat_id.' }),
          { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return new Response(JSON.stringify({ ok: false, error: 'Dữ liệu đơn hàng không hợp lệ.' }), {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }

      const text = typeof body?.message === 'string' ? body.message.trim() : '';
      const rawCode = typeof body?.orderCode === 'string' ? body.orderCode.trim().toUpperCase() : '';
      const orderCode = rawCode || 'BNL' + String(Date.now()).slice(-4);
      if (!text || text.length < 10) {
        return new Response(JSON.stringify({ ok: false, error: 'Nội dung đơn hàng trống.' }), {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }

      await setOrderStatus(env, orderCode, 'pending');
      const fullAdminMsg = `${text}\n━━━━━━━━━━━━━━━\n⏳ TRẠNG THÁI: CHỜ XÁC NHẬN\n✅ Gõ "OK" (hoặc "OK ${orderCode}") để XÁC NHẬN đơn\n❌ Gõ "HUY" (hoặc "HUY ${orderCode}") để HỦY đơn`;
      const sent = await sendZaloBotMessage(env.ZALO_BOT_TOKEN, env.ZALO_CHAT_ID, fullAdminMsg);
      return new Response(
        JSON.stringify({
          ok: sent.ok,
          orderCode,
          status: 'pending',
          message: sent.ok ? 'Đơn hàng đã gửi tới bếp và đang chờ xác nhận!' : 'Không thể gửi qua Zalo Bot lúc này.',
          detail: sent.ok ? undefined : sent.data,
        }),
        {
          status: sent.ok ? 200 : 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    // Website Real-Time Order Status Polling (GET /order-status?codes=BNL1234,BNL5678)
    if (request.method === 'GET' && url.pathname === '/order-status') {
      const codesParam = url.searchParams.get('codes') || '';
      const codes = codesParam
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^BNL\d{3,6}$/.test(c))
        .slice(0, 10);

      const statuses = {};
      for (const c of codes) {
        const st = await getOrderStatus(env, c);
        if (st) statuses[c] = st;
      }
      return new Response(JSON.stringify({ ok: true, statuses }), {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    // Zalo Bot Webhook (Admin replies "OK" / "OK BNL1234" or "HUY" to update customer website live!)
    if (request.method === 'POST' && url.pathname === '/zalo-webhook') {
      try {
        const payload = await request.json();
        const msg = payload?.message || payload?.result?.message;
        const chatId = String(msg?.chat?.id || msg?.from?.id || '');
        const rawText = String(msg?.text || '').trim();
        const norm = rawText
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim();

        if (chatId && env.ZALO_BOT_TOKEN) {
          const isAdmin = env.ZALO_CHAT_ID && chatId === String(env.ZALO_CHAT_ID);
          const codeMatch = rawText.toUpperCase().match(/(?:BNL)?(\d{4})/);

          if (isAdmin && /^(ok|xn|xac nhan|duyet|nhan|dong y)\b/.test(norm)) {
            const targetCode = codeMatch ? `BNL${codeMatch[1]}` : await getLatestPendingCode(env);
            if (targetCode) {
              await setOrderStatus(env, targetCode, 'confirmed');
              ctx.waitUntil(
                sendZaloBotMessage(
                  env.ZALO_BOT_TOKEN,
                  chatId,
                  `✅ Đã XÁC NHẬN đơn #${targetCode}!\nWebsite bên khách sẽ tự động chuyển sang xanh lá: "Bếp đã xác nhận — Đang giao nóng"!`
                )
              );
            } else {
              ctx.waitUntil(
                sendZaloBotMessage(env.ZALO_BOT_TOKEN, chatId, '⚠️ Không tìm thấy đơn đang chờ nào để xác nhận. Bạn thử gõ: OK BNLxxxx nhé!')
              );
            }
          } else if (isAdmin && /^(huy|het|tu choi|cancel)\b/.test(norm)) {
            const targetCode = codeMatch ? `BNL${codeMatch[1]}` : await getLatestPendingCode(env);
            if (targetCode) {
              await setOrderStatus(env, targetCode, 'cancelled');
              ctx.waitUntil(
                sendZaloBotMessage(
                  env.ZALO_BOT_TOKEN,
                  chatId,
                  `❌ Đã HỦY đơn #${targetCode}!\nWebsite bên khách đã cập nhật thông báo hủy đơn.`
                )
              );
            } else {
              ctx.waitUntil(
                sendZaloBotMessage(env.ZALO_BOT_TOKEN, chatId, '⚠️ Không tìm thấy mã đơn để hủy. Bạn thử gõ: HUY BNLxxxx nhé!')
              );
            }
          } else {
            ctx.waitUntil(
              sendZaloBotMessage(
                env.ZALO_BOT_TOKEN,
                chatId,
                `🥟 Bot Bánh Giò Nhà Làm đang trực 24/7!\n• Mã chat_id: ${chatId}\n• Gõ "OK" để xác nhận đơn mới nhất (hoặc "OK BNLxxxx")\n• Gõ "HUY" để hủy đơn mới nhất (hoặc "HUY BNLxxxx")`
              )
            );
          }
        }
      } catch {}
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Meta Webhook Verification (GET /webhook)
    if (request.method === 'GET' && url.pathname === '/webhook') {
      const mode = url.searchParams.get('hub.mode');
      const token = url.searchParams.get('hub.verify_token');
      const challenge = url.searchParams.get('hub.challenge');

      if (mode === 'subscribe' && token && token === env.VERIFY_TOKEN) {
        return new Response(challenge || 'OK', { status: 200 });
      }
      return new Response('Forbidden: invalid verify token', { status: 403 });
    }

    // Meta Incoming Messenger Events (POST /webhook)
    if (request.method === 'POST' && url.pathname === '/webhook') {
      const rawBody = await request.text();
      const sig = request.headers.get('x-hub-signature-256');
      const valid = await verifyMetaSignature(rawBody, sig, env.FB_APP_SECRET);
      if (!valid) {
        return new Response('Invalid signature', { status: 403 });
      }

      let payload;
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return new Response('Bad JSON', { status: 400 });
      }

      if (payload.object === 'page' && Array.isArray(payload.entry)) {
        for (const entry of payload.entry) {
          for (const event of entry.messaging || []) {
            const senderId = event.sender?.id;
            const text = event.message?.text?.trim();
            const isEcho = Boolean(event.message?.is_echo);
            if (senderId && text && !isEcho) {
              ctx.waitUntil(handleIncomingMessage(env, senderId, text));
            }
          }
        }
      }

      return new Response('EVENT_RECEIVED', { status: 200 });
    }

    return new Response('Not Found', { status: 404 });
  },
};
