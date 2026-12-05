---
title: 'Código Base'
description: 'Um guia nada bonito para geradores de código com golang'
pubDate: 'Nov 08 2025'
heroImage: '../../assets/software-develop.webp'
draft: true
locale: pt-BR
translationKey: 000002-base-code
---

```go
package main

import (
	"encoding/json"
	"fmt"
	"go/format"
	"os"
	"path/filepath"
	"strings"
	"text/template"
	"unicode"

	"github.com/pelletier/go-toml/v2"
)

type Config struct {
	InputFolder  string `toml:"input-folder"`
	OutputFolder string `toml:"output-folder"`
}

type JSONData struct {
	UIType string                 `json:"ui_type"`
	Data   map[string]interface{} `json:"data"`
}

type Field struct {
	Name     string
	Type     string
	JSONTag  string
	IsStruct bool
	Struct   *StructDef
}

type StructDef struct {
	Name   string
	Fields []Field
}

func main() {
	configData, err := os.ReadFile("conf-frog.toml")
	if err != nil {
		fmt.Fprintf(os.Stderr, "erro ao ler arquivo de configuração: %v\n", err)
		os.Exit(1)
	}

	var config Config
	if err := toml.Unmarshal(configData, &config); err != nil {
		fmt.Fprintf(os.Stderr, "erro ao fazer parse do TOML: %v\n", err)
		os.Exit(1)
	}

	if config.InputFolder == "" {
		fmt.Fprintf(os.Stderr, "erro: 'input-folder' não especificado na configuração\n")
		os.Exit(1)
	}

	if config.OutputFolder == "" {
		fmt.Fprintf(os.Stderr, "erro: 'output-folder' não especificado na configuração\n")
		os.Exit(1)
	}

	// Criar pasta de output se não existir
	if err := os.MkdirAll(config.OutputFolder, 0755); err != nil {
		fmt.Fprintf(os.Stderr, "erro ao criar pasta de output: %v\n", err)
		os.Exit(1)
	}

	// Encontrar todos os arquivos JSON na pasta de input
	jsonFiles, err := filepath.Glob(filepath.Join(config.InputFolder, "*.json"))
	if err != nil {
		fmt.Fprintf(os.Stderr, "erro ao buscar arquivos JSON: %v\n", err)
		os.Exit(1)
	}

	if len(jsonFiles) == 0 {
		fmt.Printf("Nenhum arquivo JSON encontrado em %s\n", config.InputFolder)
		return
	}

	// Processar cada arquivo JSON
	for _, jsonFile := range jsonFiles {
		if err := processJSONFile(jsonFile, config.OutputFolder); err != nil {
			fmt.Fprintf(os.Stderr, "erro ao processar %s: %v\n", jsonFile, err)
			continue
		}
		fmt.Printf("Processado: %s\n", jsonFile)
	}
}

func processJSONFile(jsonPath, outputFolder string) error {
	// Ler e parsear JSON
	data, err := os.ReadFile(jsonPath)
	if err != nil {
		return fmt.Errorf("erro ao ler arquivo: %w", err)
	}

	var jsonData JSONData
	if err := json.Unmarshal(data, &jsonData); err != nil {
		return fmt.Errorf("erro ao fazer parse do JSON: %w", err)
	}

	// Obter nome do arquivo sem extensão
	baseName := filepath.Base(jsonPath)
	fileName := strings.TrimSuffix(baseName, ".json")

	// Gerar struct principal (passando o nome do arquivo como prefixo para structs aninhadas)
	mainStruct := generateStruct(jsonData.UIType, jsonData.Data, "")

	// Gerar código
	code, err := generateGoCode("frog", mainStruct)
	if err != nil {
		return fmt.Errorf("erro ao gerar código: %w", err)
	}

	// Formatar código
	formatted, err := format.Source([]byte(code))
	if err != nil {
		return fmt.Errorf("erro ao formatar código: %w", err)
	}

	// Criar nome do arquivo de saída
	outputFile := filepath.Join(outputFolder, fileName+".go")

	// Escrever arquivo
	if err := os.WriteFile(outputFile, formatted, 0644); err != nil {
		return fmt.Errorf("erro ao escrever arquivo: %w", err)
	}

	return nil
}

func generateStruct(name string, data map[string]interface{}, parentPrefix string) *StructDef {
	// Nome da struct: se tem parentPrefix, usa parentPrefix + capitalize(name), senão só capitalize(name)
	structName := capitalize(name)
	if parentPrefix != "" {
		structName = parentPrefix + structName
	}

	structDef := &StructDef{
		Name:   structName,
		Fields: []Field{},
	}

	for key, value := range data {
		field := Field{
			Name:    capitalize(key),
			JSONTag: key,
		}

		switch v := value.(type) {
		case string:
			field.Type = "string"
		case float64:
			// Verificar se é inteiro
			if v == float64(int64(v)) {
				field.Type = "int"
			} else {
				field.Type = "float64"
			}
		case bool:
			field.Type = "bool"
		case []interface{}:
			// Array - verificar tipo do primeiro elemento
			if len(v) > 0 {
				elemType := inferType(v[0])
				field.Type = "[]" + elemType
			} else {
				field.Type = "[]interface{}"
			}
		case map[string]interface{}:
			// Struct aninhada - usar o prefixo do tipo pai
			field.IsStruct = true
			field.Struct = generateStruct(key, v, structName)
			field.Type = field.Struct.Name
		default:
			field.Type = "interface{}"
		}

		structDef.Fields = append(structDef.Fields, field)
	}

	return structDef
}

func inferType(value interface{}) string {
	switch v := value.(type) {
	case string:
		return "string"
	case float64:
		if v == float64(int64(v)) {
			return "int"
		}
		return "float64"
	case bool:
		return "bool"
	case map[string]interface{}:
		return "map[string]interface{}"
	default:
		return "interface{}"
	}
}

func capitalize(s string) string {
	if s == "" {
		return s
	}
	runes := []rune(s)
	runes[0] = unicode.ToUpper(runes[0])
	return string(runes)
}

func generateGoCode(packageName string, mainStruct *StructDef) (string, error) {
	tmpl := `// Code generated by frog; DO NOT EDIT.

package {{.Package}}

{{range .AllStructs}}
type {{.Name}} struct {
{{range .Fields}}	{{.Name}} {{.Type}} ` + "`json:\"{{.JSONTag}}\"`" + `
{{end}}}
{{end}}
`

	t, err := template.New("codegen").Parse(tmpl)
	if err != nil {
		return "", err
	}

	// Coletar todas as structs (principal + aninhadas)
	allStructs := collectAllStructs(mainStruct)

	data := struct {
		Package    string
		AllStructs []*StructDef
	}{
		Package:    packageName,
		AllStructs: allStructs,
	}

	var buf strings.Builder
	if err := t.Execute(&buf, data); err != nil {
		return "", err
	}

	return buf.String(), nil
}

func collectAllStructs(structDef *StructDef) []*StructDef {
	var all []*StructDef

	// Adicionar structs aninhadas primeiro
	for _, field := range structDef.Fields {
		if field.IsStruct && field.Struct != nil {
			all = append(all, collectAllStructs(field.Struct)...)
		}
	}

	// Adicionar a struct principal por último
	all = append(all, structDef)

	return all
}

```
