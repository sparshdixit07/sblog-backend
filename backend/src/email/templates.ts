export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function layout(preheader: string, heading: string, content: string): string {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;background:#f7f6f1;color:#29251f;font-family:Arial,Helvetica,sans-serif">
    <span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden">${escapeHtml(preheader)}</span>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;background:#f7f6f1">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #eee8d9;border-radius:20px">
          <tr><td style="padding:32px">
            <p style="margin:0 0 28px;color:#29251f;font-size:15px;font-weight:700;letter-spacing:3px">SBLOG</p>
            <h1 style="margin:0 0 18px;color:#29251f;font-size:25px;line-height:1.3">${escapeHtml(heading)}</h1>
            ${content}
            <p style="margin:32px 0 0;color:#817b70;font-size:12px;line-height:1.6">Your Ideas. Your Stories. Your World.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

function button(url: string, label: string): string {
  return `<p style="margin:24px 0">
    <a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 20px;border-radius:10px;background:#f5c542;color:#29251f;font-weight:700;text-decoration:none">${escapeHtml(label)}</a>
  </p>`;
}

export function passwordResetTemplate(name: string, resetUrl: string): EmailTemplate {
  const greeting = name ? `Hi ${name},` : "Hello,";
  return {
    subject: "Reset your SBLOG password",
    html: layout(
      "Use the secure link to reset your SBLOG password.",
      "Reset your password",
      `<p style="margin:0;color:#4f4a42;font-size:15px;line-height:1.7">${escapeHtml(greeting)} We received a request to reset your password. This link expires in 30 minutes and can only be used once.</p>
      ${button(resetUrl, "Reset password")}
      <p style="margin:0;color:#817b70;font-size:13px;line-height:1.6">If you did not request this change, you can ignore this email.</p>`,
    ),
    text: `${greeting}\n\nWe received a request to reset your SBLOG password. Use this link within 30 minutes:\n\n${resetUrl}\n\nIf you did not request this change, you can ignore this email.`,
  };
}

export function storyPublishedTemplate(
  name: string,
  title: string,
  storyUrl: string,
): EmailTemplate {
  const greeting = name ? `Hi ${name},` : "Hello,";
  return {
    subject: `Your SBLOG story is published: ${title}`,
    html: layout(
      "Your story is now available to readers.",
      "Your story is published",
      `<p style="margin:0;color:#4f4a42;font-size:15px;line-height:1.7">${escapeHtml(greeting)} Your story <strong>${escapeHtml(title)}</strong> is now live on SBLOG.</p>
      ${button(storyUrl, "Read your story")}`,
    ),
    text: `${greeting}\n\nYour story "${title}" is now published on SBLOG:\n\n${storyUrl}`,
  };
}

export function storyRejectedTemplate(
  name: string,
  title: string,
  reason: string,
): EmailTemplate {
  const greeting = name ? `Hi ${name},` : "Hello,";
  return {
    subject: `An update on your SBLOG story: ${title}`,
    html: layout(
      "Your story has feedback from the SBLOG editorial team.",
      "Your story needs revisions",
      `<p style="margin:0 0 16px;color:#4f4a42;font-size:15px;line-height:1.7">${escapeHtml(greeting)} The editorial team reviewed <strong>${escapeHtml(title)}</strong> and left feedback for you.</p>
      <div style="padding:16px;border:1px solid #eee8d9;border-radius:12px;background:#fff8e7;color:#4f4a42;font-size:14px;line-height:1.7;white-space:pre-wrap">${escapeHtml(reason)}</div>
      <p style="margin:18px 0 0;color:#817b70;font-size:13px;line-height:1.6">You can review the feedback in your SBLOG workspace and resubmit your story when it is ready.</p>`,
    ),
    text: `${greeting}\n\nThe editorial team reviewed "${title}" and left feedback:\n\n${reason}\n\nReview the feedback in your SBLOG workspace and resubmit when ready.`,
  };
}
