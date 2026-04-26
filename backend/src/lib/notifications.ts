import nodemailer from "nodemailer";

type AuthorityTagEmailInput = {
  to: string;
  postTitle: string;
  description: string;
  city: string;
  category: string;
  latitude: number;
  longitude: number;
  reporterName: string;
  postLink: string;
};

const smtpEmail = process.env.SMTP_EMAIL;
const smtpPassword = process.env.SMTP_PASSWORD;

const transporter =
  smtpEmail && smtpPassword
    ? nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: smtpEmail,
          pass: smtpPassword,
        },
      })
    : null;

function buildTaggedPostHtml(input: AuthorityTagEmailInput) {
  const mapLink = `https://www.google.com/maps?q=${input.latitude},${input.longitude}`;

  return `
    <h2>You have been tagged in a civic issue</h2>
    <p><strong>Title:</strong> ${input.postTitle}</p>
    <p><strong>Description:</strong> ${input.description}</p>
    <p><strong>City:</strong> ${input.city}</p>
    <p><strong>Category:</strong> ${input.category}</p>
    <p><strong>Reporter:</strong> ${input.reporterName}</p>
    <p><strong>Location:</strong> <a href="${mapLink}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a></p>
    <p><strong>Post Link:</strong> <a href="${input.postLink}" target="_blank" rel="noopener noreferrer">View post</a></p>
  `;
}

async function sendAuthorityTaggedEmail(input: AuthorityTagEmailInput) {
  if (!transporter || !smtpEmail) {
    return;
  }

  await transporter.sendMail({
    from: smtpEmail,
    to: input.to,
    subject: `You have been tagged in a civic issue: ${input.postTitle}`,
    html: buildTaggedPostHtml(input),
  });
}

export { sendAuthorityTaggedEmail };
