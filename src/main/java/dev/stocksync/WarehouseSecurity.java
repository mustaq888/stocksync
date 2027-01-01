package dev.stocksync;

import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class WarehouseSecurity {
    @Bean
    UserDetailsService warehouseOperator(
            @Value("${STOCKSYNC_BIND_ADDRESS:127.0.0.1}") String address,
            @Value("${STOCKSYNC_OPERATOR_PASSWORD:}") String password) {
        if (password.isEmpty() && address.equals("127.0.0.1")) {
            return new InMemoryUserDetailsManager();
        }

        int length = password.getBytes(StandardCharsets.UTF_8).length;
        if (length < 16 || length > 72) {
            throw new IllegalArgumentException("Configure a 16–72 byte STOCKSYNC_OPERATOR_PASSWORD");
        }

        String encoded = PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(password);
        return new InMemoryUserDetailsManager(User.withUsername("operator")
            .password(encoded)
            .roles("OPERATOR")
            .build());
    }

    @Bean
    SecurityFilterChain warehouseSecurityFilterChain(
            HttpSecurity http,
            @Value("${STOCKSYNC_BIND_ADDRESS:127.0.0.1}") String address,
            @Value("${STOCKSYNC_OPERATOR_PASSWORD:}") String password) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        if (password.isEmpty() && address.equals("127.0.0.1")) {
            return http.authorizeHttpRequests(auth -> auth.anyRequest().permitAll()).build();
        }

        return http.authorizeHttpRequests(auth -> auth.anyRequest().hasRole("OPERATOR"))
            .httpBasic(Customizer.withDefaults())
            .build();
    }
}
