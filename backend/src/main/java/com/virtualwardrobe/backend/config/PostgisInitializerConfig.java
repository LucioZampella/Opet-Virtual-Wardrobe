package com.virtualwardrobe.backend.config;

import org.springframework.beans.BeansException;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.util.Arrays;

/**
 * Habilita la extensión PostGIS antes de que Hibernate ejecute ddl-auto=update
 * y asegura el índice espacial GIST sobre store_listing.location al iniciar.
 */
@Configuration
public class PostgisInitializerConfig {

    @Bean
    public static BeanFactoryPostProcessor entityManagerFactoryDependsOnPostgis() {
        return new BeanFactoryPostProcessor() {
            @Override
            public void postProcessBeanFactory(ConfigurableListableBeanFactory beanFactory) throws BeansException {
                if (beanFactory.containsBeanDefinition("entityManagerFactory")) {
                    BeanDefinition emfDef = beanFactory.getBeanDefinition("entityManagerFactory");
                    String[] existing = emfDef.getDependsOn();
                    String[] updated = existing == null
                            ? new String[]{"postgisExtensionInitializer"}
                            : Arrays.copyOf(existing, existing.length + 1);
                    if (existing != null) {
                        updated[existing.length] = "postgisExtensionInitializer";
                    }
                    emfDef.setDependsOn(updated);
                }
            }
        };
    }

    @Bean
    public Object postgisExtensionInitializer(DataSource dataSource) {
        JdbcTemplate jdbcTemplate = new JdbcTemplate(dataSource);
        jdbcTemplate.execute("CREATE EXTENSION IF NOT EXISTS postgis");
        return new Object();
    }

    @Bean
    public ApplicationRunner postgisIndexInitializer(JdbcTemplate jdbcTemplate) {
        return args -> jdbcTemplate.execute(
                "CREATE INDEX IF NOT EXISTS idx_store_listing_location ON store_listing USING GIST (location)"
        );
    }
}
