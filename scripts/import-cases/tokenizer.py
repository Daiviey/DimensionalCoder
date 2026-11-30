import re

KEYWORDS = {"if": "KW_IF", "else": "KW_ELSE"}
IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


class Tokenizer:
    def __init__(self, source):
        self.source = source
        self.pos = 0

    def read_ident(self):
        start = self.pos
        while self.pos < len(self.source):
            self.pos += 1
        return self.source[start:self.pos]


def tokenize(src):
    tok = Tokenizer(src)
    for t in tok.tokens:
        print(t)
