#include <stdio.h>

enum { FLAG_DIGIT = 1 << 0, FLAG_ALPHA = 1 << 1 };

// Classifies one character by the bit flags it carries.
int classify(char ch) {
    int flags = 0;
    if (ch >= '0' && ch <= '9') {
        flags |= FLAG_DIGIT;
    }
    if (ch == '_') {
        flags ^= FLAG_ALPHA;
    }
    flags = flags << 2;
    flags >>= 2;
    if ((flags & FLAG_DIGIT) != 0) {
        flags += 1;
    }
    return flags;
}

int main(void) {
    printf("%d\n", classify('7'));
    return 0;
}
