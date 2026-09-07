# Security

Traceglass 0.1.x is intended for local review and a static public baseline demo. Its Node API is not designed for public or multi-user hosting.

Do not submit secrets, private documents, or live prompt-injection payloads in public issues. If you find a security issue, use GitHub's private vulnerability reporting for this repository if enabled; otherwise contact the maintainer through the contact options on their GitHub profile before disclosing details.

Source text and AI output are untrusted. The application renders text through React, bounds inputs, restricts local HTTP access, and validates AI quotations. These measures do not guarantee semantic correctness or eliminate prompt injection.

Keep dependencies and Ollama updated. Never disable certificate validation to install dependencies.
