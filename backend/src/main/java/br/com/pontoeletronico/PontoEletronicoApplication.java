package br.com.pontoeletronico;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class PontoEletronicoApplication {

    public static void main(String[] args) {
        SpringApplication.run(PontoEletronicoApplication.class, args);
    }
}
