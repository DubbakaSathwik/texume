"""Reads the text of a PDF, as a person would see it."""

import contextlib

import pypdfium2


def pdf_words(data: bytes) -> str:
    with contextlib.closing(pypdfium2.PdfDocument(data)) as pdf:
        text = " ".join(page.get_textpage().get_text_bounded() for page in pdf)
    return " ".join(text.split())
