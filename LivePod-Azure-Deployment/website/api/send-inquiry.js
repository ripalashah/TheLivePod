const { app } = require("@azure/functions");
const { ClientCertificateCredential } = require("@azure/identity");

const allowedServices = [
    "Multicamera production",
    "Live streaming",
    "Event recording",
    "Video editing",
    "Portable studio"
];

let credential;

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

            const emailBody = [
                "NEW LIVEPOD EVENT INQUIRY",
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
                    subject: "LivePod - New Event Inquiry",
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
            );

            if (result.status !== 202) {
                context.error("Graph mail request failed:", result.status);
                return response(502, "Unable to submit inquiry.");
            }

            return response(200, "Your inquiry has been accepted.");

        } catch (error) {
            context.error("Inquiry processing failed:", error.name);
            return response(500, "Unable to process inquiry.");
        }
    }
});
