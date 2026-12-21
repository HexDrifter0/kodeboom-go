// Package syms holds the only standard library the learner's Go code can import.
package syms

import "reflect"

var Symbols = map[string]map[string]reflect.Value{}
