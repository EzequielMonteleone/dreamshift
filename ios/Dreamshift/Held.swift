import Foundation

/// A shared chat runs as its owner: a teammate's action waits on a card for the owner's OK (server/teammatemsg.ts
/// holdRequest), and the server answers it with `held: true` and the text to show. The one rule every app reads every
/// answer of a change with (web/held.ts, Held.kt; cases web/held.cases.json, HeldTests): the text, or nil.
/// API.exchange reads it and the toast shows it instead of the caller's "Sent".
enum Held {
    static func text(_ answer: Any?) -> String? {
        // Only the boolean true (JSONSerialization gives a number 1 as an NSNumber too).
        guard let a = answer as? [String: Any], let h = a["held"] as? NSNumber, CFGetTypeID(h) == CFBooleanGetTypeID(), h.boolValue,
              let t = a["text"] as? String, !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return t
    }

    static func text(data: Data) -> String? { text(try? JSONSerialization.jsonObject(with: data)) }

    /// A call that expects a chat or a card back got a held answer: nothing to open yet, no failure to show.
    struct Waits: Error {}
}
