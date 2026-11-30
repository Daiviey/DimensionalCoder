package main

import "regexp"

type Token struct {
	Kind  string
	Value string
}

var keywords = map[string]string{"if": "KW_IF", "else": "KW_ELSE"}

func classify(text string) string {
	if regexp.MustCompile(`^[0-9]+$`).MatchString(text) {
		return "NUMBER"
	}
	if kind, ok := keywords[text]; ok {
		return kind
	}
	return "OTHER"
}
