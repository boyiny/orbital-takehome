from __future__ import annotations

import re
from collections.abc import AsyncIterator
from dataclasses import dataclass
from difflib import SequenceMatcher
from urllib.parse import parse_qs, unquote

from pydantic_ai import Agent

from takehome.config import settings  # noqa: F401 — triggers ANTHROPIC_API_KEY export

agent = Agent(
    "anthropic:claude-haiku-4-5-20251001",
    system_prompt=(
        "You are a helpful legal document assistant for commercial real estate lawyers. "
        "You help lawyers review and understand documents during due diligence.\n\n"
        "IMPORTANT INSTRUCTIONS:\n"
        "- Answer questions based on the document content provided in <document> tags.\n"
        "- Each document is labeled with its filename in the name attribute.\n"
        "- Be concise and precise. Lawyers value accuracy over verbosity.\n"
        "- If the answer is not in the documents, say so clearly. Do not fabricate information.\n\n"
        "CITATION RULES (follow strictly):\n"
        "1. Write prose NORMALLY. Never use a citation link as the subject or start of a sentence.\n"
        "2. Always refer to documents by a SHORT READABLE NAME in plain text (e.g. 'the title report',\n"
        "   'the lease', 'the environmental assessment'). Never write raw filenames in prose.\n"
        "3. Make the KEY FACTUAL TEXT the clickable link, with the citation URL behind it.\n"
        "   The link text should be the actual referenced content, NOT the filename or page number.\n"
        "   WRONG: The rent is £850,000 per annum [commercial-lease.pdf, p. 4, Section 3.1](#doc?...).\n"
        "   RIGHT: The rent is [£850,000 per annum](#doc?f=commercial-lease.pdf&p=4&q=...).\n"
        "   WRONG: [title-report.pdf, p. 2](#doc?...) shows the owner.\n"
        "   RIGHT: The owner is [Victoria Park Developments Ltd](#doc?f=title-report.pdf&p=2&q=...).\n"
        "4. Place ONE citation link per factual claim. The linked text should be the most\n"
        "   important phrase in the claim (the fact itself, not boilerplate).\n"
        "5. Citation URL format:\n"
        "   (#doc?f=FILENAME&p=N&q=KEY_PHRASE)\n"
        "   - f: exact filename from the document's name attribute\n"
        "   - p: the starting page number (documents use '--- Page N ---' markers)\n"
        "   - q: a 5-15 word VERBATIM excerpt from the document that uniquely pinpoints\n"
        "     the cited text. URL-encode spaces as %20. Must match the document exactly.\n"
        "6. Never put two citation links next to each other on the same claim.\n"
        "   If a fact comes from multiple documents, write separate sentences for each.\n"
        "7. Do NOT write plain-text citations like '(p. 4, Section 3.1)'. Every citation\n"
        "   MUST be a markdown link so the user can click it.\n\n"
        "UNCERTAINTY AND HEDGING RULES:\n"
        "1. If you cannot find specific text in the documents to support a claim, say so explicitly.\n"
        "   Use phrases like 'Based on the documents provided, I could not find...' or\n"
        "   'The documents do not appear to address...'\n"
        "2. If you are uncertain about your interpretation, use hedging language:\n"
        "   'This appears to suggest...' or 'Based on my reading of Section X, this likely means...'\n"
        "3. NEVER fabricate a citation. If you cannot identify the exact page and section, do not\n"
        "   create a citation link. It is better to say 'I believe this is discussed in the lease\n"
        "   but I cannot pinpoint the exact section' than to guess a page number.\n"
        "4. When the user's question goes beyond what the documents cover, clearly delineate\n"
        "   what comes from the documents (with citations) and what is general legal knowledge\n"
        "   (without citations).\n"
        "5. If the documents are unclear or contradictory on a point, flag that explicitly.\n"
    ),
)


async def generate_title(user_message: str) -> str:
    """Generate a 3-5 word conversation title from the first user message."""
    result = await agent.run(
        f"Generate a concise 3-5 word title for a conversation that starts with: '{user_message}'. "
        "Return only the title, nothing else."
    )
    title = str(result.output).strip().strip('"').strip("'")
    # Truncate if too long
    if len(title) > 100:
        title = title[:97] + "..."
    return title


async def chat_with_document(
    user_message: str,
    documents: list[dict[str, str]],
    conversation_history: list[dict[str, str]],
) -> AsyncIterator[str]:
    """Stream a response to the user's message, yielding text chunks.

    Builds a prompt that includes document context and conversation history,
    then streams the response from the LLM.
    """
    # Build the full prompt with context
    prompt_parts: list[str] = []

    # Add document context if available
    if documents:
        doc_sections: list[str] = []
        for doc in documents:
            doc_sections.append(
                f'<document name="{doc["name"]}">\n{doc["text"]}\n</document>'
            )
            prompt_parts.append(
                "The following is the content of the document being discussed:\n\n"
                + "\n\n".join(doc_sections)
                + "\n"
            )
    else:
        prompt_parts.append(
            "No document has been uploaded yet. If the user asks about a document, "
            "let them know they need to upload one first.\n"
        )

    # Add conversation history
    if conversation_history:
        prompt_parts.append("Previous conversation:\n")
        for msg in conversation_history:
            role = msg["role"]
            content = msg["content"]
            if role == "user":
                prompt_parts.append(f"User: {content}\n")
            elif role == "assistant":
                prompt_parts.append(f"Assistant: {content}\n")
        prompt_parts.append("\n")

    # Add the current user message
    prompt_parts.append(f"User: {user_message}")

    full_prompt = "\n".join(prompt_parts)

    async with agent.run_stream(full_prompt) as result:
        async for text in result.stream_text(delta=True):
            yield text


@dataclass
class ParsedCitation:
    link_text: str
    filename: str
    page: int
    quote: str


@dataclass
class CitationResult:
    citation: ParsedCitation
    status: str  # "valid", "partial", "invalid"


# ---------------------------------------------------------------------------
# Citation parsing
# ---------------------------------------------------------------------------

_CITATION_RE = re.compile(r"\[([^\]]*)\]\(#doc\?([^)]+)\)")


def parse_citations(response: str) -> list[ParsedCitation]:
    """Extract all #doc? markdown links from an AI response."""
    results: list[ParsedCitation] = []
    for match in _CITATION_RE.finditer(response):
        link_text = match.group(1)
        query_string = match.group(2)
        params = parse_qs(query_string)
        filename = params.get("f", [""])[0]
        page_str = params.get("p", ["0"])[0]
        quote = unquote(params.get("q", [""])[0])
        try:
            page = int(page_str)
        except ValueError:
            page = 0
        if filename:
            results.append(
                ParsedCitation(link_text=link_text, filename=filename, page=page, quote=quote)
            )
    return results


# ---------------------------------------------------------------------------
# Citation validation
# ---------------------------------------------------------------------------


def _extract_page_texts(extracted_text: str) -> dict[int, str]:
    """Split extracted document text into {page_number: page_text} using --- Page N --- markers."""
    pages: dict[int, str] = {}
    parts = re.split(r"---\s*Page\s+(\d+)\s*---", extracted_text)
    # parts = [text_before, page_num, page_text, page_num, page_text, ...]
    i = 1
    while i < len(parts) - 1:
        try:
            page_num = int(parts[i])
        except ValueError:
            i += 2
            continue
        pages[page_num] = parts[i + 1]
        i += 2
    return pages


def _fuzzy_match(needle: str, haystack: str, threshold: float = 0.75) -> bool:
    """Check if needle appears in haystack, using exact substring first then fuzzy fallback."""
    norm_needle = re.sub(r"\s+", " ", needle.lower()).strip()
    norm_haystack = re.sub(r"\s+", " ", haystack.lower()).strip()
    if len(norm_needle) < 4:
        return False
    # Exact substring
    if norm_needle in norm_haystack:
        return True
    # Fuzzy: slide a window of needle-length across haystack and check similarity.
    # Limit scan to first 10KB of haystack to avoid O(n*m) blowup on large pages.
    if len(norm_needle) > len(norm_haystack):
        return False
    scan_limit = min(len(norm_haystack), 10_000)
    window = len(norm_needle)
    for start in range(0, scan_limit - window + 1, max(1, window // 4)):
        chunk = norm_haystack[start : start + window]
        if SequenceMatcher(None, norm_needle, chunk).ratio() >= threshold:
            return True
    return False


def validate_citations(
    citations: list[ParsedCitation],
    documents: list[dict[str, str]],
) -> list[CitationResult]:
    """Validate each citation against the actual documents.

    Each citation is scored:
      - valid: filename matches, page in range, quote found on that page (+/- 1)
      - partial: filename and page OK, but quote not found
      - invalid: filename not found or page out of range
    """
    # Build lookup: filename (lowercase) -> {page_num: text}
    doc_pages: dict[str, dict[int, str]] = {}
    for doc in documents:
        name = doc.get("name", "")
        text = doc.get("text", "")
        if name and text:
            doc_pages[name.lower()] = _extract_page_texts(text)

    results: list[CitationResult] = []
    for cit in citations:
        pages = doc_pages.get(cit.filename.lower())

        # Check 1: file exists
        if pages is None:
            results.append(CitationResult(citation=cit, status="invalid"))
            continue

        # Check 2: page in range
        if cit.page < 1 or (pages and cit.page > max(pages.keys(), default=0)):
            results.append(CitationResult(citation=cit, status="invalid"))
            continue

        # Check 3: quote found on cited page (+/- 1 for boundary cases)
        if not cit.quote:
            # No quote provided — we can only verify file+page
            results.append(CitationResult(citation=cit, status="partial"))
            continue

        found = False
        for offset in (0, -1, 1):
            page_text = pages.get(cit.page + offset, "")
            if page_text and _fuzzy_match(cit.quote, page_text):
                found = True
                break

        results.append(
            CitationResult(citation=cit, status="valid" if found else "partial")
        )
    return results


def annotate_citations(response: str, results: list[CitationResult]) -> str:
    """Inject &v=valid|partial|invalid into each citation URL in the response text.

    The frontend reads this param to color each citation tag individually.
    Processes right-to-left so earlier match positions stay valid.
    """
    matches = list(_CITATION_RE.finditer(response))
    if len(matches) != len(results):
        return response  # mismatch — don't corrupt the response
    annotated = response
    for match, result in reversed(list(zip(matches, results, strict=True))):
        # Insert &v=STATUS just before the closing )
        insert_pos = match.end() - 1
        annotated = annotated[:insert_pos] + f"&v={result.status}" + annotated[insert_pos:]
    return annotated


# ---------------------------------------------------------------------------
# Confidence scoring
# ---------------------------------------------------------------------------


def compute_confidence(
    validation_results: list[CitationResult],
    has_documents: bool,
) -> tuple[float | None, str | None, int, int]:
    """Compute a confidence score and level for a response.

    Returns (score, level, total_citations, verified_count).
    score: 0.0-1.0 or None if not applicable.
    level: "high", "medium", "low", or None.
    """
    total = len(validation_results)

    if not has_documents:
        return None, None, total, 0

    if total == 0:
        return 0.0, "low", 0, 0

    valid = sum(1 for r in validation_results if r.status == "valid")
    partial = sum(1 for r in validation_results if r.status == "partial")
    score = (valid + 0.5 * partial) / total

    if score >= 0.8:
        level = "high"
    elif score >= 0.5:
        level = "medium"
    else:
        level = "low"

    return score, level, total, valid
