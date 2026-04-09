"""Tests for citation parsing, validation, annotation, and confidence scoring."""

from __future__ import annotations

from takehome.services.llm import (
    ParsedCitation,
    CitationResult,
    _extract_page_texts,
    _fuzzy_match,
    annotate_citations,
    compute_confidence,
    parse_citations,
    validate_citations,
)


# ---------------------------------------------------------------------------
# _extract_page_texts
# ---------------------------------------------------------------------------


class TestExtractPageTexts:
    def test_basic_extraction(self) -> None:
        text = "--- Page 1 ---\nHello world\n\n--- Page 2 ---\nSecond page"
        pages = _extract_page_texts(text)
        assert 1 in pages
        assert 2 in pages
        assert "Hello world" in pages[1]
        assert "Second page" in pages[2]

    def test_empty_string(self) -> None:
        assert _extract_page_texts("") == {}

    def test_no_markers(self) -> None:
        assert _extract_page_texts("Just some text without page markers") == {}

    def test_single_page(self) -> None:
        text = "--- Page 1 ---\nOnly one page"
        pages = _extract_page_texts(text)
        assert len(pages) == 1
        assert "Only one page" in pages[1]

    def test_non_sequential_pages(self) -> None:
        text = "--- Page 3 ---\nThird\n\n--- Page 7 ---\nSeventh"
        pages = _extract_page_texts(text)
        assert set(pages.keys()) == {3, 7}

    def test_whitespace_in_markers(self) -> None:
        text = "---  Page 1  ---\nContent"
        pages = _extract_page_texts(text)
        assert 1 in pages


# ---------------------------------------------------------------------------
# _fuzzy_match
# ---------------------------------------------------------------------------


class TestFuzzyMatch:
    def test_exact_substring(self) -> None:
        assert _fuzzy_match("hello world", "say hello world today") is True

    def test_case_insensitive(self) -> None:
        assert _fuzzy_match("Hello World", "say hello world today") is True

    def test_whitespace_normalization(self) -> None:
        assert _fuzzy_match("hello  world", "hello world") is True

    def test_no_match(self) -> None:
        assert _fuzzy_match("completely different", "hello world") is False

    def test_short_needle_rejected(self) -> None:
        assert _fuzzy_match("hi", "hi there") is False

    def test_fuzzy_near_match(self) -> None:
        # 75% similarity with minor difference in a longer string
        assert _fuzzy_match(
            "the tenant shall pay rent quarterly",
            "the tenant shall pay rent quarterly in advance",
        ) is True

    def test_fuzzy_too_different(self) -> None:
        # Very different strings should fail
        assert _fuzzy_match("apples and oranges", "cats and dogs forever") is False

    def test_needle_longer_than_haystack(self) -> None:
        assert _fuzzy_match("this is a very long needle", "short") is False

    def test_empty_needle(self) -> None:
        assert _fuzzy_match("", "some text") is False

    def test_multiline_haystack(self) -> None:
        assert _fuzzy_match("section 3", "blah\nsection 3\nmore") is True


# ---------------------------------------------------------------------------
# parse_citations
# ---------------------------------------------------------------------------


class TestParseCitations:
    def test_single_citation(self) -> None:
        text = "The rent is [£850,000](#doc?f=lease.pdf&p=4&q=rent%20is%20850)"
        citations = parse_citations(text)
        assert len(citations) == 1
        assert citations[0].filename == "lease.pdf"
        assert citations[0].page == 4
        assert citations[0].quote == "rent is 850"
        assert citations[0].link_text == "£850,000"

    def test_multiple_citations(self) -> None:
        text = (
            "The rent is [£850k](#doc?f=lease.pdf&p=4&q=rent)."
            " The owner is [Corp Ltd](#doc?f=title.pdf&p=2&q=owner)."
        )
        citations = parse_citations(text)
        assert len(citations) == 2
        assert citations[0].filename == "lease.pdf"
        assert citations[1].filename == "title.pdf"

    def test_no_citations(self) -> None:
        assert parse_citations("No citations here.") == []

    def test_non_doc_links_ignored(self) -> None:
        text = "See [Google](https://google.com) for more."
        assert parse_citations(text) == []

    def test_missing_filename_skipped(self) -> None:
        text = "[text](#doc?p=4&q=quote)"
        assert parse_citations(text) == []

    def test_invalid_page_defaults_to_zero(self) -> None:
        text = "[text](#doc?f=file.pdf&p=abc&q=quote)"
        citations = parse_citations(text)
        assert len(citations) == 1
        assert citations[0].page == 0

    def test_url_encoded_quote(self) -> None:
        text = "[text](#doc?f=file.pdf&p=1&q=hello%20world%26more)"
        citations = parse_citations(text)
        assert citations[0].quote == "hello world&more"

    def test_empty_quote(self) -> None:
        text = "[text](#doc?f=file.pdf&p=1)"
        citations = parse_citations(text)
        assert len(citations) == 1
        assert citations[0].quote == ""

    def test_citation_with_validation_param(self) -> None:
        text = "[text](#doc?f=file.pdf&p=1&q=hello&v=valid)"
        citations = parse_citations(text)
        assert len(citations) == 1
        assert citations[0].filename == "file.pdf"


# ---------------------------------------------------------------------------
# validate_citations
# ---------------------------------------------------------------------------


SAMPLE_DOCS = [
    {
        "name": "lease.pdf",
        "text": (
            "--- Page 1 ---\nIntroduction to the lease.\n\n"
            "--- Page 2 ---\nThe tenant shall pay rent of eight hundred thousand.\n\n"
            "--- Page 3 ---\nTermination clauses here."
        ),
    },
    {
        "name": "title-report.pdf",
        "text": (
            "--- Page 1 ---\nTitle Number: LN782451\n"
            "Title Type: Absolute Freehold\nOwner: Victoria Park Ltd."
        ),
    },
]


class TestValidateCitations:
    def test_valid_citation(self) -> None:
        citations = [
            ParsedCitation(
                link_text="rent",
                filename="lease.pdf",
                page=2,
                quote="tenant shall pay rent",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert len(results) == 1
        assert results[0].status == "valid"

    def test_file_not_found(self) -> None:
        citations = [
            ParsedCitation(
                link_text="text",
                filename="nonexistent.pdf",
                page=1,
                quote="anything",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "invalid"

    def test_page_out_of_range(self) -> None:
        citations = [
            ParsedCitation(
                link_text="text",
                filename="lease.pdf",
                page=99,
                quote="anything",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "invalid"

    def test_page_zero(self) -> None:
        citations = [
            ParsedCitation(
                link_text="text",
                filename="lease.pdf",
                page=0,
                quote="anything",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "invalid"

    def test_quote_not_found_partial(self) -> None:
        citations = [
            ParsedCitation(
                link_text="text",
                filename="lease.pdf",
                page=2,
                quote="this text does not exist anywhere in the document",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "partial"

    def test_no_quote_is_partial(self) -> None:
        citations = [
            ParsedCitation(
                link_text="text",
                filename="lease.pdf",
                page=2,
                quote="",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "partial"

    def test_adjacent_page_match(self) -> None:
        """Quote on page 3 should match when citation says page 2 (±1 tolerance)."""
        citations = [
            ParsedCitation(
                link_text="text",
                filename="lease.pdf",
                page=2,
                quote="Termination clauses",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "valid"

    def test_case_insensitive_filename(self) -> None:
        citations = [
            ParsedCitation(
                link_text="text",
                filename="Lease.PDF",
                page=1,
                quote="Introduction to the lease",
            )
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "valid"

    def test_multiple_citations_mixed(self) -> None:
        citations = [
            ParsedCitation(
                link_text="a", filename="lease.pdf", page=2, quote="tenant shall pay rent"
            ),
            ParsedCitation(
                link_text="b", filename="fake.pdf", page=1, quote="anything"
            ),
            ParsedCitation(
                link_text="c", filename="lease.pdf", page=1, quote="nonexistent quote text here"
            ),
        ]
        results = validate_citations(citations, SAMPLE_DOCS)
        assert results[0].status == "valid"
        assert results[1].status == "invalid"
        assert results[2].status == "partial"

    def test_empty_documents_list(self) -> None:
        citations = [
            ParsedCitation(link_text="text", filename="any.pdf", page=1, quote="q")
        ]
        results = validate_citations(citations, [])
        assert results[0].status == "invalid"

    def test_empty_citations_list(self) -> None:
        assert validate_citations([], SAMPLE_DOCS) == []


# ---------------------------------------------------------------------------
# annotate_citations
# ---------------------------------------------------------------------------


class TestAnnotateCitations:
    def test_single_annotation(self) -> None:
        response = "Rent is [£850k](#doc?f=lease.pdf&p=4&q=rent)."
        results = [
            CitationResult(
                citation=ParsedCitation("£850k", "lease.pdf", 4, "rent"),
                status="valid",
            )
        ]
        annotated = annotate_citations(response, results)
        assert "&v=valid)" in annotated
        assert annotated.count("&v=") == 1

    def test_multiple_annotations(self) -> None:
        response = (
            "[a](#doc?f=a.pdf&p=1&q=x) and [b](#doc?f=b.pdf&p=2&q=y)"
        )
        results = [
            CitationResult(
                citation=ParsedCitation("a", "a.pdf", 1, "x"), status="valid"
            ),
            CitationResult(
                citation=ParsedCitation("b", "b.pdf", 2, "y"), status="partial"
            ),
        ]
        annotated = annotate_citations(response, results)
        assert "&v=valid)" in annotated
        assert "&v=partial)" in annotated

    def test_mismatched_count_returns_original(self) -> None:
        response = "[a](#doc?f=a.pdf&p=1&q=x)"
        results: list[CitationResult] = []  # mismatch: 1 citation, 0 results
        assert annotate_citations(response, results) == response

    def test_no_citations_no_change(self) -> None:
        response = "No citations here."
        assert annotate_citations(response, []) == response

    def test_preserves_surrounding_text(self) -> None:
        response = "Before [text](#doc?f=f.pdf&p=1&q=q) after."
        results = [
            CitationResult(
                citation=ParsedCitation("text", "f.pdf", 1, "q"), status="invalid"
            )
        ]
        annotated = annotate_citations(response, results)
        assert annotated.startswith("Before ")
        assert annotated.endswith(" after.")


# ---------------------------------------------------------------------------
# compute_confidence
# ---------------------------------------------------------------------------


class TestComputeConfidence:
    def test_no_documents(self) -> None:
        score, level, total, verified = compute_confidence([], has_documents=False)
        assert score is None
        assert level is None
        assert total == 0
        assert verified == 0

    def test_zero_citations_with_documents(self) -> None:
        score, level, total, verified = compute_confidence([], has_documents=True)
        assert score == 0.0
        assert level == "low"
        assert total == 0
        assert verified == 0

    def test_all_valid(self) -> None:
        results = [
            CitationResult(
                citation=ParsedCitation("a", "f.pdf", 1, "q"), status="valid"
            ),
            CitationResult(
                citation=ParsedCitation("b", "f.pdf", 2, "q"), status="valid"
            ),
        ]
        score, level, total, verified = compute_confidence(results, has_documents=True)
        assert score == 1.0
        assert level == "high"
        assert total == 2
        assert verified == 2

    def test_all_invalid(self) -> None:
        results = [
            CitationResult(
                citation=ParsedCitation("a", "f.pdf", 1, "q"), status="invalid"
            ),
            CitationResult(
                citation=ParsedCitation("b", "f.pdf", 2, "q"), status="invalid"
            ),
        ]
        score, level, total, verified = compute_confidence(results, has_documents=True)
        assert score == 0.0
        assert level == "low"
        assert verified == 0

    def test_mixed_results_medium(self) -> None:
        results = [
            CitationResult(
                citation=ParsedCitation("a", "f.pdf", 1, "q"), status="valid"
            ),
            CitationResult(
                citation=ParsedCitation("b", "f.pdf", 2, "q"), status="invalid"
            ),
        ]
        score, level, total, verified = compute_confidence(results, has_documents=True)
        assert score == 0.5
        assert level == "medium"

    def test_partial_counts_half(self) -> None:
        results = [
            CitationResult(
                citation=ParsedCitation("a", "f.pdf", 1, "q"), status="partial"
            ),
        ]
        score, level, total, verified = compute_confidence(results, has_documents=True)
        assert score == 0.5
        assert level == "medium"
        assert verified == 0  # partial doesn't count as verified

    def test_high_threshold(self) -> None:
        """4 valid + 1 partial = (4 + 0.5) / 5 = 0.9 → high."""
        results = [
            CitationResult(citation=ParsedCitation("a", "f.pdf", i, "q"), status="valid")
            for i in range(4)
        ] + [
            CitationResult(
                citation=ParsedCitation("b", "f.pdf", 5, "q"), status="partial"
            )
        ]
        score, level, total, verified = compute_confidence(results, has_documents=True)
        assert score == 0.9
        assert level == "high"
        assert total == 5
        assert verified == 4
