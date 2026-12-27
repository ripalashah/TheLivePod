const { app } = require("@azure/functions");
const { ClientCertificateCredential } = require("@azure/identity");
const { randomUUID } = require("node:crypto");
const allowedServices = [
    "Multicamera production",
    "Live streaming",
    "Event recording",
    "Video editing",
    "Portable studio"
];

let credential;
const replyHistory = new Map();

function allowAutoReply(email) {
    const now = Date.now();
    const duration = 60 * 60 * 1000;

    for (const [address, timestamp] of replyHistory) {
        if (now - timestamp >= duration) {
            replyHistory.delete(address);
        }
    }

    const key = email.trim().toLowerCase();

    if (replyHistory.has(key) || replyHistory.size >= 20) {
        return false;
    }

    replyHistory.set(key, now);
    return true;
}
function response(status, message) {
    return {
        status,
        jsonBody: { message }
    };
}

app.http("send-inquiry", {
    methods: ["POST"],
    authLevel: "anonymous",

    handler: async (request, context) => {
        try {
            const env = process.env;

            // Prevent public email submission until spam protection is configured.
            if (!env.TURNSTILE_SECRET_KEY) {
                return response(503, "Inquiry service is not yet enabled.");
            }

            const raw = await request.text();

            if (raw.length > 20000) {
                return response(413, "Inquiry is too large.");
            }

            let data;

            try {
                data = JSON.parse(raw);
            } catch {
                return response(400, "Invalid inquiry.");
            }

            if (!data || typeof data !== "object") {
                return response(400, "Invalid inquiry.");
            }

            const required = [
                ["name", 150],
                ["email", 254],
                ["type", 100],
                ["details", 5000]
            ];

            for (const [field, limit] of required) {
                if (
                    typeof data[field] !== "string" ||
                    !data[field].trim() ||
                    data[field].length > limit
                ) {
                    return response(400, `Invalid ${field}.`);
                }
            }

            const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (!emailPattern.test(data.email)) {
                return response(400, "Invalid email address.");
            }

            if (
                !Array.isArray(data.services) ||
                !data.services.length ||
                data.services.length > allowedServices.length ||
                !data.services.every(s => allowedServices.includes(s))
            ) {
                return response(400, "Invalid service selection.");
            }

            // Verify anti-bot challenge on the server.
            if (typeof data.turnstileToken !== "string" ||
                !data.turnstileToken ||
                data.turnstileToken.length > 2048) {
                return response(400, "Please complete verification.");
            }

            const verification = await fetch(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                {
                    method: "POST",
                    body: new URLSearchParams({
                        secret: env.TURNSTILE_SECRET_KEY,
                        response: data.turnstileToken
                    }),
                    signal: AbortSignal.timeout(8000)
                }
            );

            if (!verification.ok) {
                return response(503, "Verification is unavailable.");
            }

            const verified = await verification.json();

            if (
                !verified.success ||
                !["thelivepod.com", "www.thelivepod.com"]
                    .includes(verified.hostname) ||
                verified.action !== "livepod_inquiry"
            ) {
                return response(400, "Verification failed.");
            }

            // Authenticate with Microsoft Entra.
            if (!credential) {
                const certificate = Buffer.from(
                    env.AZURE_CERTIFICATE_BASE64,
                    "base64"
                ).toString("utf8");

                credential = new ClientCertificateCredential(
                    env.AZURE_TENANT_ID,
                    env.AZURE_CLIENT_ID,
                    { certificate }
                );
            }

            const token = await credential.getToken(
                "https://graph.microsoft.com/.default"
            );

            const optional = (value, max = 250) =>
                typeof value === "string"
                    ? value.trim().slice(0, max)
                    : "Not specified";
            // Generate a unique inquiry reference.
const year = new Date().getUTCFullYear();

const inquiryReference =
    `LP-${year}-${randomUUID().replace(/-/g, "").toUpperCase()}`;

let listSaved = false;

// Validate SharePoint choice values.
const allowedEventTypes = [
    "Cultural event",
    "Corporate event",
    "Concert / performance",
    "Private event",
    "Other"
];

if (!allowedEventTypes.includes(data.type)) {
    return response(400, "Invalid event type.");
}

const listFields = {
    Title: inquiryReference,
    CustomerName: data.name.trim(),
    CustomerEmail: data.email.trim(),
    Organization: optional(data.organization),
    Phone: optional(data.phone),
    EventType: data.type,
    EventLocation: optional(data.location),
    Services: data.services.join(", "),
    EventDetails: data.details,
    InquiryStatus: "New",
    PaymentStatus: "Not Invoiced"
};

// Include the event date only when provided and valid.
if (data.date) {
    if (
        typeof data.date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data.date)
    ) {
        return response(400, "Invalid event date.");
    }

    const eventDate = new Date(`${data.date}T12:00:00Z`);

    if (
        Number.isNaN(eventDate.getTime()) ||
        eventDate.toISOString().slice(0, 10) !== data.date
    ) {
        return response(400, "Invalid event date.");
    }

    listFields.EventDate = eventDate.toISOString();
}

// Save the inquiry to Microsoft Lists.
try {
    if (!env.SHAREPOINT_SITE_ID || !env.SHAREPOINT_LIST_ID) {
        throw new Error("SharePoint settings missing.");
    }

    const siteId = encodeURIComponent(
        env.SHAREPOINT_SITE_ID
    );

    const listId = encodeURIComponent(
        env.SHAREPOINT_LIST_ID
    );

    const listResult = await fetch(
        `https://graph.microsoft.com/v1.0/sites/${siteId}/lists/${listId}/items`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token.token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                fields: listFields
            }),
            signal: AbortSignal.timeout(8000)
        }
    );

    listSaved = listResult.status === 201;

    if (!listSaved) {
        context.error(
            "SharePoint inquiry creation failed:",
            listResult.status
        );
    }

} catch (error) {
    context.error(
        "SharePoint inquiry processing error:",
        error.name
    );
}
            const emailBody = [
                "NEW LIVEPOD EVENT INQUIRY",
                "",
                 `Inquiry Reference: ${inquiryReference}`,
                `Microsoft Lists: ${listSaved ? "Saved" : "Not saved or not confirmed - please investigate"}`,
                "",
                `Name: ${data.name}`,
                `Email: ${data.email}`,
                `Organization: ${optional(data.organization)}`,
                `Phone: ${optional(data.phone)}`,
                `Event type: ${data.type}`,
                `Event date: ${optional(data.date)}`,
                `Location: ${optional(data.location)}`,
                `Services: ${data.services.join(", ")}`,
                "",
                "Event details:",
                data.details
            ].join("\n");

            const message = {
                message: {
                    subject: `LivePod - New Event Inquiry - ${inquiryReference}`,
                    body: {
                        contentType: "Text",
                        content: emailBody
                    },
                    toRecipients: [
                        {
                            emailAddress: {
                                address: env.MAIL_TO
                            }
                        }
                    ],
                    replyTo: [
                        {
                            emailAddress: {
                                address: data.email
                            }
                        }
                    ]
                },
                saveToSentItems: true
            };

            const sender = encodeURIComponent(
                env.MAIL_FROM_ID || env.MAIL_FROM
            );

            const result = await fetch(
                `https://graph.microsoft.com/v1.0/users/${sender}/sendMail`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${token.token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(message),
                    signal: AbortSignal.timeout(12000)
                }
            ).catch(() => null);

           if (result?.status !== 202) {

    context.error(
        "Graph mail request failed:",
        result?.status || "Network error"
    );

    if (listSaved) {
        return response(
            200,
            "Your inquiry has been saved."
        );
    }

    return response(
        502,
        "Unable to submit inquiry."
    );
}

// Send customer acknowledgment.
const customerEmail = data.email.trim();

const testRecipientAllowed =
    !env.AUTO_REPLY_TEST_EMAIL ||
    customerEmail.toLowerCase() ===
        env.AUTO_REPLY_TEST_EMAIL.trim().toLowerCase();

if (
    env.AUTO_REPLY_ENABLED === "true" &&
    testRecipientAllowed &&
    customerEmail.toLowerCase() !== env.MAIL_FROM.toLowerCase() &&
    customerEmail.toLowerCase() !== env.MAIL_TO.toLowerCase() &&
    allowAutoReply(customerEmail)
) {
    try {
        const acknowledgment = {
            message: {
                subject: "Thank you for contacting LivePod — Inquiry Received",

                body: {
                    contentType: "HTML",
                    content: `
                    <div style="background:#f1f5f9;padding:24px;font-family:Arial,sans-serif;">
                        <div style="max-width:600px;margin:auto;background:#ffffff;
                                    border-radius:12px;overflow:hidden;">

                            <div style="background:#0b132b;padding:30px;text-align:center;">
                                <h1 style="color:#ffffff;margin:0;font-size:36px;">
                                    Live<span style="color:#3b82f6;">Pod</span>
                                </h1>
                                <p style="color:#cbd5e1;font-size:12px;letter-spacing:2px;">
                                    PRODUCTION WITHOUT BOUNDARIES
                                </p>
                            </div>

                            <div style="padding:30px;color:#334155;line-height:1.7;">

                                <h2 style="color:#0b132b;text-align:center;">
                                    Inquiry Received!
                                </h2>

                                <p>Hello,</p>

                                <p>
                                    Thank you for considering <strong>LivePod</strong>
                                    for your upcoming event.
                                </p>

                                <p>
                                    Our team will review your production
                                    requirements and contact you to discuss
                                    availability and next steps.
                                </p>

                                <div style="background:#eff6ff;padding:20px;border-radius:8px;">
                                    <strong style="color:#0b132b;">
                                        Our Production Services
                                    </strong>

                                    <ul>
                                        <li>Multicamera live production</li>
                                        <li>Event live streaming and recording</li>
                                        <li>Portable broadcast studio</li>
                                        <li>Video editing and motion graphics</li>
                                    </ul>
                                </div>

                                <p>
                                    We look forward to bringing your
                                    story to every screen.
                                </p>

                                <p>
                                    Best regards,<br>
                                    <strong>The LivePod Team</strong>
                                </p>

                            </div>

                            <div style="background:#0b132b;color:#ffffff;
                                        padding:24px;text-align:center;">

                                <p>
                                    <a href="mailto:quotes@thelivepod.com"
                                       style="color:#ffffff;">
                                        quotes@thelivepod.com
                                    </a>
                                </p>

                                <p>
                                    <a href="https://thelivepod.com"
                                       style="color:#60a5fa;">
                                        www.thelivepod.com
                                    </a>
                                </p>

                                <p style="font-size:11px;color:#cbd5e1;">
                                    This automated acknowledgment does
                                    not confirm a booking. If you did
                                    not submit an inquiry, please
                                    disregard this message.
                                </p>

                            </div>

                        </div>
                    </div>
                    `
                },

                toRecipients: [
                    {
                        emailAddress: {
                            address: customerEmail
                        }
                    }
                ]
            },

            saveToSentItems: true
        };

        const confirmationResult = await fetch(
            `https://graph.microsoft.com/v1.0/users/${sender}/sendMail`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token.token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(acknowledgment),
                signal: AbortSignal.timeout(8000)
            }
        );

        if (confirmationResult.status !== 202) {
            context.warn(
                "Customer acknowledgment was not accepted:",
                confirmationResult.status
            );
        }

    } catch (error) {
        context.warn(
            "Customer acknowledgment failed:",
            error.name
        );
    }
}

return response(200, "Your inquiry has been accepted.");

        } catch (error) {
            context.error("Inquiry processing failed:", error.name);
            return response(500, "Unable to process inquiry.");
        }
    }
});
